export function errorMessage(t: (key: string) => string, e: unknown) {
  const key = "error." + ((e as { code?: string })?.code || "network");
  return t(key) === key ? "Не удалось выполнить действие. Попробуйте ещё раз." : t(key);
}
