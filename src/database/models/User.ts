import mongoose, { Document, Model, Schema } from 'mongoose';

export interface IUser extends Document {
  email: string;
  name?: string;
  password?: string;
  image?: string;
  googleId?: string;
  appleId?: string;
  isPremium: boolean;
  premiumStripe: boolean;
  premiumStore: boolean;
  storePremiumExpiresAt?: Date | null;
  /**
   * Whether the store subscription renews at `storePremiumExpiresAt`: false
   * once the player turned renewal off (cancelled), null when unknown or when
   * there is no store subscription. Read by the admin trial overview.
   */
  storeWillRenew?: boolean | null;
  /**
   * The store subscription as RevenueCat last described it, so beheer can
   * tell a free trial from a paid period: `trial`, `intro` or `normal`; the
   * plan (`yearly`, `monthly`, `lifetime`); and the store (`app_store`,
   * `play_store`, ...). Null before it was first recorded.
   */
  storePeriodType?: string | null;
  storePlan?: string | null;
  storeName?: string | null;
  hasLifetimePremium: boolean;
  /**
   * Price test arms this account was put in, by test id
   * (`src/lib/price-test.ts`). Written once per test and never changed, so a
   * player sees the same price on the website and in the app, every visit.
   */
  priceTests?: Record<string, string> | null;
  /**
   * Premium switched on by hand (support, beheer). Set by
   * `recomputeUserPremium` (premium-state.ts) the first time it finds
   * `isPremium` with no Stripe, store or lifetime flag behind it, so a later
   * purchase that ends does not take the manual grant with it. To take a
   * manual grant away, set both this and `isPremium` to false.
   */
  premiumGranted?: boolean;
  /**
   * Premium inherited from a group licence, valid until this moment.
   *
   * Denormalized from `GroupLicense` for the same reason
   * `storePremiumExpiresAt` is: `getPremiumSnapshot` is synchronous and called
   * on nearly every request, and a per-request licence lookup would be a query
   * on every page. Kept in step by the licence write paths; expiry needs no
   * job because it is a date comparison.
   */
  groupPremiumUntil?: Date | null;
  /**
   * A dated manual grant from beheer ("Premium geven"). With `premiumGranted`
   * true, the grant runs until this moment; null/absent means no end date
   * (levenslang, or a legacy grant from before grants were dated). Lapses by
   * itself: every read compares the date (`manualGrantActive`), so no job has
   * to switch it off. See `lib/admin/premium-grants.ts`.
   */
  premiumGrantedUntil?: Date | null;
  premiumGrantedAt?: Date | null;
  premiumGrantedBy?: mongoose.Types.ObjectId | null;
  premiumGrantedNote?: string | null;
  /** Audit trail of every grant and revoke, oldest first. */
  premiumGrantLog?: Array<{
    action: 'grant' | 'revoke';
    duration?: string | null;
    until?: Date | null;
    note?: string | null;
    by?: mongoose.Types.ObjectId | null;
    byEmail?: string | null;
    byName?: string | null;
    at: Date;
  }>;
  /**
   * Where the account was created: `web-desktop`, `web-mobile`, `ios` or
   * `android`, and how (`email`, `google`, `apple`). Absent on accounts from
   * before this was recorded; `lib/admin/platform.ts` derives those on read.
   */
  signupPlatform?: 'web-desktop' | 'web-mobile' | 'ios' | 'android';
  signupMethod?: 'email' | 'google' | 'apple';
  /** Last visit or app open, written at most once per Amsterdam day. */
  lastActiveAt?: Date | null;
  lastSeenPlatform?: 'web-desktop' | 'web-mobile' | 'ios' | 'android' | null;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripeSubscriptionStatus?: string;
  /**
   * The rest of the Stripe subscription as the last webhook described it
   * (src/lib/stripe-billing.ts), so pages and the trial reminder need no Stripe
   * call. `stripeSubscriptionEventAt` is the `created` time of that event:
   * an older event arriving late is not applied over a newer one.
   */
  stripeSubscriptionPlan?: 'monthly' | 'yearly';
  stripeCurrentPeriodEnd?: Date | null;
  stripeCancelAtPeriodEnd?: boolean;
  stripeTrialStart?: Date | null;
  stripeTrialEnd?: Date | null;
  stripePriceAmount?: number | null;
  stripePriceCurrency?: string | null;
  stripeSubscriptionEventAt?: Date | null;
  /** When the "trial ends soon" mail is due (day 5 of a 7-day trial). */
  stripeTrialReminderAt?: Date | null;
  /** Subscription id the trial reminder was sent for: one mail per trial. */
  stripeTrialReminderSentFor?: string | null;
  stripeTrialReminderSentAt?: Date | null;
  xp: number;
  level: number;
  levelTitle: string;
  streak: number;
  bestStreak: number;
  lastPlayedAt?: Date;
  badges: string[];
  quizzesPlayed: number;
  averageScore: number;
  /**
   * Legacy one-room-ever flag. Superseded by `multiplayerGamesHosted`, kept
   * only so existing accounts can be backfilled exactly once.
   */
  freeMultiplayerRoomCreated: boolean;
  /** Games this user has actually started as host; counts against the free quota. */
  multiplayerGamesHosted: number;
  /**
   * Calendar month the monthly hosting allowance was last spent in, as
   * `YYYY-MM` in Europe/Amsterdam. A key from a previous month means the
   * allowance has refilled, so no scheduled reset job exists.
   */
  multiplayerMonthlyPeriod?: string;
  /** Games hosted from the monthly allowance during `multiplayerMonthlyPeriod`. */
  multiplayerMonthlyGamesHosted?: number;
  role: 'user' | 'admin';
  nameUpdatedAt?: Date;
  /**
   * "Wachtwoord vergeten": the SHA-256 of the newest reset token and when it
   * stops working. The token itself is only in the mail. Both are cleared by
   * the reset that uses them. See `lib/auth/reset-token.ts`.
   */
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  /**
   * The player mascot, stored as catalogue ids rather than an image. Absent
   * until the user opens the customiser; `resolveAvatar` then derives a stable
   * one from their id so nobody is ever faceless. See `lib/avatar.ts`.
   */
  avatar?: {
    character?: string;
    color?: string;
    background?: string;
    accessory?: string;
  };
  onboarding?: {
    bibleReadingFrequency?: string;
    knowledgeLevel?: string;
    interests?: string[];
  };
  settings?: {
    themePreference?: 'light' | 'dark' | 'system';
    showBibleReferences?: boolean;
    preferredDifficulty?: 'all' | 'easy' | 'medium' | 'hard';
    questionFontSize?: 'normal' | 'large';
    questionTimerSeconds?: number;
    readPassageFirst?: boolean;
    quizSetupSeen?: boolean;
  };
  createdAt: Date;
}

const UserSchema: Schema = new Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String },
  password: { type: String },
  image: { type: String },
  googleId: { type: String },
  appleId: { type: String, unique: true, sparse: true, index: true },
  isPremium: { type: Boolean, default: false },
  premiumStripe: { type: Boolean, default: false },
  premiumStore: { type: Boolean, default: false },
  storePremiumExpiresAt: { type: Date, default: null },
  storeWillRenew: { type: Boolean, default: null },
  storePeriodType: { type: String, default: null },
  storePlan: { type: String, default: null },
  storeName: { type: String, default: null },
  hasLifetimePremium: { type: Boolean, default: false },
  priceTests: { type: Schema.Types.Mixed, default: undefined },
  premiumGranted: { type: Boolean },
  groupPremiumUntil: { type: Date, default: null },
  premiumGrantedUntil: { type: Date },
  premiumGrantedAt: { type: Date },
  premiumGrantedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  premiumGrantedNote: { type: String },
  premiumGrantLog: {
    type: [
      {
        _id: false,
        action: { type: String, enum: ['grant', 'revoke'], required: true },
        duration: { type: String },
        until: { type: Date },
        note: { type: String },
        by: { type: Schema.Types.ObjectId, ref: 'User' },
        byEmail: { type: String },
        byName: { type: String },
        at: { type: Date, required: true },
      },
    ],
    default: undefined,
  },
  // No enum guard on the platform fields: a newer deployment may add a value
  // and an older running one must not reject the write.
  signupPlatform: { type: String },
  signupMethod: { type: String },
  lastActiveAt: { type: Date },
  lastSeenPlatform: { type: String },
  stripeCustomerId: { type: String, index: true },
  stripeSubscriptionId: { type: String, index: true },
  stripeSubscriptionStatus: { type: String },
  stripeSubscriptionPlan: { type: String, enum: ['monthly', 'yearly'] },
  stripeCurrentPeriodEnd: { type: Date },
  stripeCancelAtPeriodEnd: { type: Boolean },
  stripeTrialStart: { type: Date },
  stripeTrialEnd: { type: Date },
  stripePriceAmount: { type: Number },
  stripePriceCurrency: { type: String },
  stripeSubscriptionEventAt: { type: Date },
  stripeTrialReminderAt: { type: Date, index: { sparse: true } },
  stripeTrialReminderSentFor: { type: String },
  stripeTrialReminderSentAt: { type: Date },
  xp: { type: Number, default: 0, index: true },
  level: { type: Number, default: 1 },
  levelTitle: { type: String, default: 'Zoeker' },
  streak: { type: Number, default: 0 },
  bestStreak: { type: Number, default: 0 },
  lastPlayedAt: { type: Date },
  badges: { type: [String], default: [] },
  quizzesPlayed: { type: Number, default: 0 },
  averageScore: { type: Number, default: 0 },
  freeMultiplayerRoomCreated: { type: Boolean, default: false },
  // Deliberately has no `default` fallback in application code: a missing
  // field means "never backfilled", which is how the legacy boolean is
  // migrated (see `lib/multiplayer/quota.ts`).
  multiplayerGamesHosted: { type: Number, default: 0 },
  // No defaults: "never spent a monthly game" and "spent one in a month that
  // has since passed" both have to read as a full allowance, which an absent
  // period key already expresses.
  multiplayerMonthlyPeriod: { type: String },
  multiplayerMonthlyGamesHosted: { type: Number },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  nameUpdatedAt: { type: Date },
  // Sparse: only accounts with a pending reset carry one.
  passwordResetTokenHash: { type: String, index: { sparse: true } },
  passwordResetExpiresAt: { type: Date },
  // No enum guard here on purpose: `normalizeAvatar` already rejects unknown
  // ids, and a schema enum would reject a part added in a newer release before
  // this deployment restarts.
  avatar: {
    character: { type: String },
    color: { type: String },
    background: { type: String },
    accessory: { type: String },
  },
  onboarding: {
    bibleReadingFrequency: { type: String },
    knowledgeLevel: { type: String },
    interests: { type: [String], default: [] },
  },
  // Only preferences the app actually reads live here. `emailNotifications`,
  // `soundEffects` and `dailyReminder` were removed: nothing consumed them, so
  // the settings page was offering switches that changed nothing. Existing
  // documents may still carry those keys; Mongoose ignores them on read.
  settings: {
    themePreference: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
    showBibleReferences: { type: Boolean, default: true },
    preferredDifficulty: { type: String, enum: ['all', 'easy', 'medium', 'hard'], default: 'all' },
    questionFontSize: { type: String, enum: ['normal', 'large'], default: 'normal' },
    // Chosen on the quiz start screen and remembered from then on, so the
    // reader sets up how they want to study once rather than every quiz.
    questionTimerSeconds: { type: Number, enum: [0, 30, 60, 90], default: 0 },
    readPassageFirst: { type: Boolean, default: false },
    // Set the first time a quiz is started from the setup panel, so that panel
    // can open collapsed from then on.
    quizSetupSeen: { type: Boolean, default: false },
  },
}, { timestamps: true });

UserSchema.index({ xp: -1 });
UserSchema.index({ createdAt: -1 });

const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default User;
