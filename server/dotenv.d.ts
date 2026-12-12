/** The project's .env file as plain key-value pairs; empty when the file does not exist. */
export function readDotEnv(file: string | URL): Record<string, string>
