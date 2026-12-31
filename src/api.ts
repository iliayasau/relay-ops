export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api(path: string, body?: unknown, method = "POST") {
  const response = await fetch(
    path,
    body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : undefined,
  );
  if (!response.ok) {
    let message = "Request failed. Please try again.";
    try {
      const result: unknown = await response.json();
      if (
        result &&
        typeof result === "object" &&
        "error" in result &&
        typeof result.error === "string" &&
        result.error.trim()
      )
        message = result.error;
    } catch {
      // A gateway may return HTML or an empty body instead of API JSON.
    }
    throw new ApiError(message, response.status);
  }
  return response.json();
}
