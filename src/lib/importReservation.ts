import { z } from "zod";
import type { Settings } from "../types";

const Item = z.object({
  kind: z.enum(["flight", "lodging", "transport", "place"]),
  name: z
    .string()
    .describe('Short title, e.g. "JL 5 Tokyo HND → New York JFK", "Hotel Granvia Kyoto", "Dinner at Narisawa".'),
  date: z.string().describe("Start date, YYYY-MM-DD, in the local time of where it happens."),
  startTime: z.string().nullable().describe("Local start time, HH:MM 24-hour, or null."),
  endDate: z.string().nullable().describe("End date YYYY-MM-DD (checkout, arrival), or null."),
  endTime: z.string().nullable().describe("Local end time, HH:MM 24-hour, or null."),
  address: z
    .string()
    .nullable()
    .describe("Where to be at the start: street address, or airport/station name. Null if not stated."),
  confirmation: z.string().nullable().describe("Booking reference or confirmation number, or null."),
  notes: z.string().nullable().describe("Other details worth keeping: seat, terminal, room type, phone."),
  cost: z.number().nullable().describe("Total price paid for this item, or null if not stated."),
  costCurrency: z.string().nullable().describe("ISO 4217 code for cost, or null."),
});

const Extraction = z.object({ items: z.array(Item) });

export type ImportedItem = z.infer<typeof Item>;

const SYSTEM = `You extract travel bookings from text a traveller pastes in: confirmation emails, e-tickets, booking pages.

Return one item per bookable thing. A round trip is two flight items, and each connecting flight is its own item. A hotel stay is a single lodging item with check-in as the start and check-out as the end. Trains, buses, ferries and car rentals are transport. Restaurant reservations, tours and tickets are place.

Only report what the text states. Use null for anything missing; never guess a date, time or price. If the text has no year, use the trip year given in the message. If nothing in the text is a booking, return an empty list.`;

export async function extractReservations(
  text: string,
  settings: Pick<Settings, "anthropicApiKey" | "importModel">,
  tripContext: string,
): Promise<ImportedItem[]> {
  // Loaded on demand so the SDK stays out of the main bundle.
  const [{ default: Anthropic }, { zodOutputFormat }] = await Promise.all([
    import("@anthropic-ai/sdk"),
    import("@anthropic-ai/sdk/helpers/zod"),
  ]);

  // The key lives only on this device and requests go straight to Anthropic.
  // Acceptable for a personal app; a shared deployment should proxy instead.
  const client = new Anthropic({
    apiKey: settings.anthropicApiKey,
    dangerouslyAllowBrowser: true,
  });

  try {
    // Server-side refusal fallback: if a safety classifier misfires on a
    // pasted email, the API reruns the request on another model in the same
    // call. Only these model families accept the parameter.
    const supportsFallback = /^claude-(opus-5|fable-5|sonnet-5-5)/.test(settings.importModel);

    const response = await client.beta.messages.parse({
      model: settings.importModel,
      ...(supportsFallback
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
      max_tokens: 16000,
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `${tripContext}\n\n<pasted_text>\n${text}\n</pasted_text>`,
        },
      ],
      output_config: { effort: "low", format: zodOutputFormat(Extraction) },
    });

    if (response.stop_reason === "refusal") {
      throw new Error("The model declined to process this text.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new Error("The text was too long to process in one go. Try pasting one booking at a time.");
    }
    if (!response.parsed_output) {
      throw new Error("Couldn't read the model's answer. Try again.");
    }
    return response.parsed_output.items;
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      throw new Error("Anthropic rejected the API key. Check it in Settings.");
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new Error("Rate limited by Anthropic. Wait a moment and try again.");
    }
    if (err instanceof Anthropic.APIConnectionError) {
      throw new Error("Couldn't reach Anthropic. Check your connection.");
    }
    if (err instanceof Anthropic.APIError) {
      throw new Error(`Anthropic API error (${err.status}): ${err.message}`);
    }
    throw err;
  }
}
