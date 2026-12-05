export type FlagSetting = {
  enabled: boolean;
  /** 0 to 100: the share of users who get the flag when it is enabled. */
  percent: number;
};

export type Settings = {
  flags: Record<string, FlagSetting>;
  limits: {
    /** null means unlimited. */
    maxSeats: number | null;
    exportRows: number;
    apiPerMinute: number;
  };
  ui: {
    banner: string;
    theme: "light" | "dark";
    locale: string;
    features: string[];
  };
  notifications: {
    email: boolean;
    digestHour: number;
  };
};

/** A partial settings object: only the keys somebody chose to change. */
export type Patch = { [key: string]: unknown };

export type Env = "dev" | "staging" | "prod";

export type Ctx = {
  env: Env;
  orgId: string;
  userId: string;
};
