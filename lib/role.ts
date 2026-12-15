import type { Role } from "./types";

export const ROLE_LABEL: Record<Role, string> = {
  organiser: "Event Organiser",
  student: "Student",
  restaurant: "Swiggy Partner",
};

export const ROLE_HOME: Record<Role, string> = {
  organiser: "/organiser",
  student: "/student",
  restaurant: "/restaurant",
};

export function roleHome(role: Role | null | undefined): string {
  return role ? ROLE_HOME[role] : "/onboarding";
}

export function isRole(value: unknown): value is Role {
  return value === "organiser" || value === "student" || value === "restaurant";
}
