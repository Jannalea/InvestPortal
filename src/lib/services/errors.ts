export class ServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ServiceError";
  }
}

export class NotFoundError extends ServiceError {
  constructor(message = "Der Antrag wurde nicht gefunden oder Sie haben keinen Zugriff.") {
    super(message);
    this.name = "NotFoundError";
  }
}
