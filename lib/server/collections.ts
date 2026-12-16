import type { Role } from "@/lib/types";

export interface UserDoc {
  _id: string;
  googleId: string;
  email: string;
  name: string;
  picture?: string;
  roles: Role[];
  activeRole: Role | null;
  profile: {
    rollNo?: string;
    department?: string;
    year?: string;
    campus?: string;
    phone?: string;
  };
  restaurantId?: string | null;
  createdAt: string;
}

export interface InviteDoc {
  _id: string;
  code: string;
  role: "organiser" | "restaurant";
  note?: string;
  createdBy: string;
  createdByName?: string;
  usedBy?: string | null;
  usedAt?: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface PaymentDoc {
  _id: string;
  eventId: string;
  organiserId: string;
  restaurantId: string;
  amount: number;
  method: "online" | "offline";
  status?: "pending" | "confirmed";
  reference: string;
  at: string;
  recordedBy: string;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  roles: Role[];
  activeRole: Role | null;
  profile: UserDoc["profile"];
  restaurantId?: string | null;
}

export function publicUser(user: UserDoc): PublicUser {
  return {
    id: user._id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    roles: user.roles,
    activeRole: user.activeRole,
    profile: user.profile,
    restaurantId: user.restaurantId ?? null,
  };
}
