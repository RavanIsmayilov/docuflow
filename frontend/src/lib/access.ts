import type { Role } from "@/api/types";

export function canProcess(role: Role) {
  return role !== "viewer";
}

export function canManage(role: Role) {
  return role === "owner" || role === "manager";
}
