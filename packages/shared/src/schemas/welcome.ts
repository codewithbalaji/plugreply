import * as z from "zod"; // this way the build leaves out zod's translations, half of the chat worker
import { phoneNumber } from "../phone";
import { termsVersion } from "../yes-words";
import { website } from "./bots";

/** What an owner can choose, in the order of the list. The database has the same keys. */
export const businessKinds = {
  online_shop: "Online shop",
  shop: "Shop or showroom",
  food_travel: "Food, hotel or travel",
  services: "Services and repairs",
  factory: "Factory or wholesale",
  clinic: "Clinic or health",
  school: "School or coaching",
  other: "Something else",
};
export type BusinessKind = keyof typeof businessKinds;
/** We can't take these yet, and their waiting screen says so. */
export const notYetKinds: readonly BusinessKind[] = ["clinic", "school"];

export const heardFromPlaces = {
  google: "Google",
  friend: "A friend or another business",
  whatsapp: "WhatsApp",
  social: "Instagram, Facebook or YouTube",
  saw_chat: "I saw the chat on a website",
  wrote_to_me: "BellReply wrote to me",
  other: "Something else",
};
export type HeardFrom = keyof typeof heardFromPlaces;

/** What the owner reads when something is missing. */
export const welcomeWords = {
  website: "Type your website, or tick that you don't have one yet.",
  terms: "Please tick this box to go on.",
  newTerms: "Our Terms have changed. Please open this page again.",
  whatsapp:
    "Enter all digits of your WhatsApp number. Outside India, start with + and your country code.",
};

/** One of a list, or nothing: the empty first line of the list, null and left out are all the same. */
const choice = <Key extends string>(list: Record<Key, string>) =>
  z
    .literal([...(Object.keys(list) as Key[]), ""], "Choose one from the list.")
    .nullish()
    .transform((chosen) => (chosen || null) as Key | null);

const whatsapp = z
  .string(welcomeWords.whatsapp)
  .max(1000, welcomeWords.whatsapp) // nobody types this much, so cleaning it is never slow
  .transform((typed, context) => {
    const number = phoneNumber(typed);
    if (number) return number;
    context.addIssue({ code: "custom", message: welcomeWords.whatsapp });
    return z.NEVER;
  });

const answers = {
  /**
   * What the owner typed. Null: "I don't have one yet". Left out: the owner has a bot, so we know the website. The
   * server refuses that for all others, with welcomeWords.website.
   */
  website: z.string().trim().min(1, welcomeWords.website).pipe(website).nullish(),
  kind: choice(businessKinds),
  heardFrom: choice(heardFromPlaces),
};

/** PUT /api/welcome: "Change my answers", when the welcome page is done. Terms and news aren't asked again. */
export const answersRequest = z.object(answers);
export type AnswersRequest = z.input<typeof answersRequest>;

/** POST /api/welcome: the welcome page. The words of a yes are ours (yesWords), so any words sent along are left out. */
export const welcomeRequest = z.object({
  ...answers,
  /**
   * termsVersion when the box is ticked. A page that was open while the Terms changed sends an older one, and nobody
   * accepts words they didn't see.
   */
  terms: z.literal(termsVersion, {
    error: ({ input }) =>
      input && typeof input === "string" ? welcomeWords.newTerms : welcomeWords.terms,
  }),
  /** The box "email me" is ticked. */
  newsByEmail: z.boolean(),
  /** The number typed under the box "on WhatsApp", also when it is still empty. Null: the box isn't ticked. */
  newsByWhatsapp: whatsapp.nullable(),
});
export type WelcomeRequest = z.input<typeof welcomeRequest>;
/** To POST and PUT. What comes next is in ownerWelcome, so load that again. */
export type WelcomeResponse = { saved: true };

/** POST /api/account/yes: the two switches in Settings. The Terms can't be taken back there. */
export const yesRequest = z.discriminatedUnion("what", [
  z.object({ what: z.literal("email"), on: z.boolean() }),
  z.discriminatedUnion("on", [
    z.object({ what: z.literal("whatsapp"), on: z.literal(true), whatsapp }),
    z.object({ what: z.literal("whatsapp"), on: z.literal(false) }),
  ]),
]);
export type YesRequest = z.input<typeof yesRequest>;
/** The moment of the yes. Null: it is off now, and a WhatsApp number is deleted. */
export type YesResponse = { since: string | null };

/** What to ask the table accounts for, as the signed-in owner. Then read it with ownerWelcome. */
export const ownerWelcomeColumns =
  "let_in_at, welcome_answers(website, kind, heard_from, whatsapp), owner_yeses(what, is_yes, created_at)";

const saved = z.object({
  let_in_at: z.string().nullable(),
  welcome_answers: z
    .object({
      website: z.string().nullable(),
      kind: choice(businessKinds).catch(null),
      heard_from: choice(heardFromPlaces).catch(null),
      whatsapp: z.string().nullable(),
    })
    .nullable(),
  owner_yeses: z.array(z.object({ what: z.string(), is_yes: z.boolean(), created_at: z.string() })),
});

/**
 * Where the owner is on the way in. `needsWelcome` comes first, also for owners who are in: they see the page once.
 * Then `isWaiting`. A deleted account shows neither its answers nor its yeses, so look at deleted_at before this.
 */
export const ownerWelcome = saved.transform((account) => {
  const { let_in_at, welcome_answers: answers, owner_yeses: yeses } = account;
  /** Since when it is a yes. Null: never asked, not ticked, or taken back. */
  const since = (what: "email" | "whatsapp") => {
    const last = yeses
      .filter((yes) => yes.what === what)
      .reduce<(typeof yeses)[number] | undefined>(
        (a, b) => (a && Date.parse(a.created_at) > Date.parse(b.created_at) ? a : b),
        undefined,
      );
    return last?.is_yes ? last.created_at : null;
  };
  return {
    needsWelcome: !answers,
    isWaiting: !let_in_at,
    /** Null until the welcome page is done. `website` is a host, and null when there is none yet. */
    answers: answers && {
      website: answers.website,
      kind: answers.kind,
      heardFrom: answers.heard_from,
    },
    news: {
      emailSince: since("email"),
      whatsappSince: since("whatsapp"),
      /** The saved number: +919876543210 or +14155550100. Show it with readablePhone. */
      whatsapp: answers?.whatsapp ?? null,
    },
  };
});
export type OwnerWelcome = z.output<typeof ownerWelcome>;
