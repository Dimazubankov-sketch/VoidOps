export function registerUpdateSaver(save: () => Promise<boolean>) {
  const flush = () => {
    if (document.hidden) void save();
  };
  document.addEventListener("visibilitychange", flush);
  return () => document.removeEventListener("visibilitychange", flush);
}
