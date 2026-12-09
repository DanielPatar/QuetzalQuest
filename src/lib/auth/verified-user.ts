declare const verifiedBrand: unique symbol;

/** A user whose identity was confirmed by the Auth server in this request (DESIGN §6.3.2). */
export type VerifiedUser = {
  readonly id: string;
  readonly email: string | null;
  readonly [verifiedBrand]: true;
};

/** Only requireUser() (and test harnesses) may mint a VerifiedUser. */
export function mintVerifiedUser(id: string, email: string | null): VerifiedUser {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("invalid user id");
  }
  return { id, email } as VerifiedUser;
}
