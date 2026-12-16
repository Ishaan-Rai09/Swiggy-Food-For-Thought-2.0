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

export interface SwiggyAddress {
  id: string;
  label?: string;
  address?: string;
}

export interface SwiggyMenuSearchItem {
  menuItemId: string;
  name: string;
  price?: number;
  isVeg?: boolean;
  hasVariants?: boolean;
  hasAddons?: boolean;
  restaurantId?: string;
  restaurantName?: string;
  inStock?: boolean;
  variations?: unknown;
  variantsV2?: unknown;
  addons?: unknown;
}

export interface SwiggyCart {
  cartId?: string;
  restaurantName?: string;
  items: {
    menuItemId?: string;
    name?: string;
    quantity?: number;
    subtotal?: number;
    total?: number;
    finalPrice?: number;
    isVeg?: boolean;
    variants?: unknown;
    addons?: unknown;
  }[];
  itemCount?: number;
  pricing?: { itemTotal?: number; deliveryCharge?: number; taxes?: number; toPay?: number };
  offers?: { couponApplied?: string | null; couponDiscount?: number };
  raw?: unknown;
}

export interface SwiggyStoredOrder {
  _id?: string;
  userId?: string;
  id: string;
  swiggyOrderId: string;
  eventId?: string | null;
  status: string;
  paymentStatus?: string;
  restaurantName?: string;
  totalAmount?: number | string | null;
  addressId?: string;
  paasId?: string;
  upiIntentUrl?: string;
  bridgeUrl?: string;
  isQrFlow?: boolean;
  cartId?: string;
  lat?: number;
  lng?: number;
  items?: unknown;
  placedAt: string;
  updatedAt: string;
}
