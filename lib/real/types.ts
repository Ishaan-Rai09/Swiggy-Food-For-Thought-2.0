import type { AppState, Role } from "@/lib/types";

export interface RealPayment {
  id: string;
  eventId: string;
  amount: number;
  method: "online" | "offline";
  status: "pending" | "confirmed";
  reference: string;
  at: string;
  confirmedAt?: string | null;
}

export interface RealInvite {
  id: string;
  code: string;
  role: "organiser" | "restaurant";
  note?: string;
  usedBy?: string | null;
  usedAt?: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface RealMeta {
  user: {
    id: string;
    email: string;
    name: string;
    picture?: string;
    roles: Role[];
    activeRole: Role | null;
    restaurantId?: string | null;
    campus?: string;
  };
  config: {
    mongo: boolean;
    google: boolean;
    auth: boolean;
    online: boolean;
  };
  serverTime: string;
  passes?: Record<string, string>;
  swiggy: {
    connected: boolean;
    userName?: string;
    connectedAt?: string;
  };
}

export interface RealSnapshot extends AppState {
  payments: RealPayment[];
  invites: RealInvite[];
  meta: RealMeta;
}

export interface SwiggyRestaurant {
  name: string;
  restaurantId?: string;
  area?: string;
  cuisine?: string;
  rating?: number;
  distanceKm?: number;
  availabilityStatus?: string;
  raw?: unknown;
}

export interface SwiggyMenuItem {
  name: string;
  type: "Veg" | "Non-veg";
  price?: number;
}
