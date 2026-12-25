const STORAGE_KEY = "docuflow.workspace";

export const recentWorkspace = {
  read: () => localStorage.getItem(STORAGE_KEY),
  write: (id: string) => localStorage.setItem(STORAGE_KEY, id),
};
