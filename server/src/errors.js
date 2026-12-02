// Error con código HTTP y mensaje para el usuario (en español).
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields; // { campo: 'mensaje' } para errores de formulario
  }
}
