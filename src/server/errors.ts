/** An error whose message is safe and friendly enough to show the user. */
export class UserFacingError extends Error {
  constructor(
    message: string,
    public readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "UserFacingError";
  }
}

export class PlanLimitError extends UserFacingError {
  constructor(message: string) {
    super(message);
    this.name = "PlanLimitError";
  }
}

export class NotFoundError extends UserFacingError {
  constructor(what = "That item") {
    super(`${what} could not be found.`);
    this.name = "NotFoundError";
  }
}
