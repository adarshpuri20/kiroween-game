export const DEFAULT_OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";

export function resolveEndpoint(
  flag: string | undefined,
  env: Record<string, string | undefined>,
): string {
  if (flag !== undefined && flag !== "") return flag;
  const fromEnv = env["OVERPASS_ENDPOINT"];
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;
  return DEFAULT_OVERPASS_ENDPOINT;
}
