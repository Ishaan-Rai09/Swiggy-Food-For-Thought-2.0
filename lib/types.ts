export type Role = "organiser" | "student";
export type RealRole = Role;

export type EventStatus = "draft" | "requested" | "confirmed" | "rejected" | "cancelled" | "locked" | "completed";
export type KitchenStatus = "awaiting" | "preparing" | "ready" | "completed";
export type AckStatus = "awaiting" | "accepted" | "cannot-fulfil";
export type BookingStatus = "requested" | "accepted" | "rejected";
export type MealChoice = "collect" | "skip" | null;
export type OrderStatus =
  | "pending"
  | "paid"
  | "preparing"
  | "ready"
  | "collected"
  | "cancelled"
  | "refunded"
  // legacy demo statuses
  | "valid"
  | "redeemed";

export interface Student {
  id: string;
  name: string;
  rollNo: string;
  email: string;
  department: string;
  year: string;
  campus: string;
}

export interface Restaurant {
  id: string;
  name: string;
  area: string;
  cuisine: string;
  rating: number;
  prepMinutes: number;
  maxExtraCapacity: number;
  phone: string;
  manager: string;
  image: string;
  menu?: MenuItem[];
}

export interface ComparableEvent {
  id: string;
  name: string;
  category: string;
  term: string;
  registrations: number;
  attended: number;
  mealRequests: number;
}

export interface MenuItem {
  name: string;
  type: "Veg" | "Non-veg";
  price?: number;
}

export interface ForecastFactor {
  label: string;
  detail: string;
  value: string;
}

export interface Forecast {
  method: "historical" | "baseline";
  registrations: number;
  confirmations: number;
  baseMealRatio: number;
  appliedRatio: number;
  predicted: number;
  lower: number;
  upper: number;
  recommendedGuaranteed: number;
  recommendedFlexible: number;
  confidence: number;
  comparableCount: number;
  factors: ForecastFactor[];
  explanation: string;
  generatedAt: string;
}

export interface FestEvent {
  id: string;
  name: string;
  description?: string;
  category: string;
  campus: string;
  date: string; // ISO date (yyyy-mm-dd)
  checkInTime: string; // HH:mm
  startTime: string;
  endTime: string;
  expectedRegistrations: number;
  confirmedAttendees: number;
  mealType: "Veg" | "Non-veg" | "Mixed";
  mealName: string;
  guaranteedMeals: number;
  flexibleCapacity: number;
  mealPrice: number;
  reservationFee: number;
  spendingLimit: number;
  collectionTime: string; // HH:mm
  lockDeadline: string; // HH:mm — reservation / demand lock deadline
  prepDeadline?: string; // ISO datetime — final preparation cutoff
  collectionLocation?: string;
  restaurantId: string;
  // Booking workflow. Legacy rows omit these and are treated as accepted.
  bookingStatus?: BookingStatus;
  requestedGuaranteed?: number;
  requestedFlexible?: number;
  approvedGuaranteed?: number;
  approvedFlexible?: number;
  maxApprovedCapacity?: number;
  shortfall?: number;
  menuItems: MenuItem[];
  status: EventStatus;
  restaurantAck: AckStatus;
  finalQuantity: number | null;
  lockedAt: string | null;
  kitchenStatus: KitchenStatus;
  deadlineMissed: boolean;
  forecast: Forecast;
  registeredStudentIds: string[];
  confirmedStudentIds: string[];
  createdAt: string;
  image: string;
}

export interface CheckIn {
  id: string;
  eventId: string;
  studentId: string;
  at: string; // ISO datetime
  meal: MealChoice;
  mealAt: string | null;
  method: "qr-scan" | "manual" | "student-app" | "simulated";
}

export type TicketStatus = "valid" | "redeemed";

export interface MealTicket {
  id: string;
  eventId: string;
  studentId: string;
  token: string;
  issuedAt: string;
  status: TicketStatus;
  redeemedAt: string | null;
  source: "event" | "offer";
}

export type OfferStatus = "pending" | "live" | "declined" | "sold-out" | "expired";

export interface Offer {
  id: string;
  eventId: string;
  restaurantId: string;
  title: string;
  mealType: "Veg" | "Non-veg";
  description: string;
  originalPrice: number;
  price: number;
  slots: number;
  slotsRemaining: number;
  pickupStart: string; // HH:mm
  pickupEnd: string;
  expiresAt: string; // ISO
  status: OfferStatus;
  createdAt: string;
  image: string;
  releasedFromCapacity: boolean;
}

export interface Order {
  id: string;
  offerId: string;
  eventId: string;
  restaurantId: string;
  studentId: string;
  token: string;
  amount: number;
  createdAt: string;
  status: OrderStatus;
  redeemedAt: string | null;
  paymentReference?: string | null;
  paidAt?: string | null;
  reservedUntil?: string | null;
  collectedAt?: string | null;
}

export interface ActivityItem {
  id: string;
  at: string;
  role: Role | "system";
  kind:
    | "checkin"
    | "meal"
    | "lock"
    | "ack"
    | "offer"
    | "purchase"
    | "redeem"
    | "event"
    | "shortfall";
  text: string;
  meta?: string;
}

export interface Notification {
  id: string;
  at: string;
  title: string;
  body: string;
  read: boolean;
  role: Role | "all";
  tone: "info" | "success" | "warn";
}

export interface AppState {
  role: Role;
  campus: string;
  currentStudentId: string;
  currentRestaurantId: string;
  students: Student[];
  restaurants: Restaurant[];
  comparables: ComparableEvent[];
  events: FestEvent[];
  checkIns: CheckIn[];
  tickets: MealTicket[];
  offers: Offer[];
  orders: Order[];
  activity: ActivityItem[];
  notifications: Notification[];
  version: number;
}

export interface EventStats {
  registered: number;
  confirmed: number;
  checkedIn: number;
  lunch: number;
  skip: number;
  pendingChoice: number;
  pendingCheckIn: number;
  attendanceRate: number;
  mealRate: number;
}
