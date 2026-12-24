export const online = import.meta.env.MODE === "server";
export const user = { id: "local", mailAddress: "demo@voidops.ru", firstName: "Демо", lastName: "", avatarVersion: 0 };
export const useSession = <T>(get: (state: { user: typeof user }) => T) => get({ user });
