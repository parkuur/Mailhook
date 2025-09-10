import { ZodError, prettifyError } from 'zod';


export class ProxyError extends Error {
  code: number;
  public_message?: string;

  constructor (
    message: string,
    code: number = 500,
    public_message: string | undefined = undefined
  ) {
    super (message);
    this.code = code;
    if (public_message)
      this.public_message = public_message;
  }
}


export class ValidationError extends ProxyError {
  constructor (
    obj: ZodError | string,
    code: number = 400,
    public_message: string | undefined = undefined
  ) {
    super(
      obj instanceof ZodError ? prettifyError(obj) : obj,
      code,
      public_message
    );
  }
}
