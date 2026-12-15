import { buildForecast } from "./engine";
import type {
  ActivityItem,
  AppState,
  CheckIn,
  ComparableEvent,
  FestEvent,
  MealTicket,
  Offer,
  Restaurant,
  Student,
} from "./types";
import { atTime, todayISO } from "./utils";

export const APP_VERSION = 3;

const FIRST_NAMES = [
  "Aarav", "Ananya", "Rohan", "Ishita", "Kabir", "Meera", "Vivaan", "Sara", "Aditya", "Priya",
  "Arjun", "Nisha", "Dhruv", "Tanya", "Karthik", "Riya", "Siddharth", "Aisha", "Yash", "Neha",
  "Aman", "Simran", "Rahul", "Pooja", "Nikhil", "Kavya", "Manav", "Diya", "Harsh", "Avni",
  "Sahil", "Tanvi", "Varun", "Sneha", "Abhinav", "Aditi", "Karan", "Ritika", "Pranav", "Shreya",
  "Devansh", "Nandini", "Tarun", "Sakshi", "Raghav", "Ira", "Akash", "Mira", "Gaurav", "Anika",
];

const LAST_NAMES = [
  "Mehta", "Sharma", "Singh", "Verma", "Gupta", "Bhatia", "Kaur", "Gill", "Arora", "Kapoor",
  "Nair", "Menon", "Iyer", "Reddy", "Das", "Joshi", "Mishra", "Chawla", "Sethi", "Bansal",
];

const DEPARTMENTS = [
  "B.Tech CSE", "B.Tech ECE", "B.Tech Mechanical", "BBA", "B.Des", "B.Tech IT", "MCA",
];

export const CAMPUSES = [
  "Chitkara University, Punjab",
  "Chitkara University, Himachal",
  "LPU, Jalandhar",
  "VIT, Vellore",
];

export const DEMO_EVENT_ID = "evt-hackathon-2026";
export const DEMO_STUDENT_ID = "stu-001";
export const DEMO_RESTAURANT_ID = "rest-campus-kitchen";

const RESTAURANTS: Restaurant[] = [
  {
    id: "rest-campus-kitchen",
    name: "Campus Kitchen Co.",
    area: "Chitkara University Gate 2",
    cuisine: "North Indian • Thali",
    rating: 4.6,
    prepMinutes: 25,
    maxExtraCapacity: 25,
    phone: "+91 98140 22190",
    manager: "Rohit Bansal",
    image: "/food/veg-meal-box.jpg",
  },
  {
    id: "rest-punjab-rasoi",
    name: "Punjab Rasoi",
    area: "Zirakpur Road",
    cuisine: "Punjabi • Wraps",
    rating: 4.4,
    prepMinutes: 30,
    maxExtraCapacity: 30,
    phone: "+91 99880 44127",
    manager: "Harleen Kaur",
    image: "/food/paneer-wrap.jpg",
  },
  {
    id: "rest-chai-unit",
    name: "The Chai Unit",
    area: "Student Centre, Block C",
    cuisine: "Snacks • Chai",
    rating: 4.5,
    prepMinutes: 18,
    maxExtraCapacity: 40,
    phone: "+91 97290 11568",
    manager: "Vikram Rana",
    image: "/food/chole-bhature.jpg",
  },
];

const COMPARABLES: ComparableEvent[] = [
  { id: "cmp-1", name: "Hack Fest 2025", category: "Hackathon", term: "Mar 2025", registrations: 120, attended: 96, mealRequests: 84 },
  { id: "cmp-2", name: "CodeSprint Spring", category: "Hackathon", term: "Feb 2025", registrations: 90, attended: 72, mealRequests: 59 },
  { id: "cmp-3", name: "TechSprint 2024", category: "Tech Fest", term: "Nov 2024", registrations: 140, attended: 110, mealRequests: 95 },
  { id: "cmp-4", name: "Design Jam", category: "Workshop", term: "Sep 2025", registrations: 70, attended: 58, mealRequests: 47 },
  { id: "cmp-5", name: "Robotics Meetup", category: "Society Meetup", term: "Aug 2025", registrations: 60, attended: 48, mealRequests: 41 },
  { id: "cmp-6", name: "Open Source Day", category: "Tech Fest", term: "Apr 2025", registrations: 110, attended: 88, mealRequests: 76 },
];

function makeStudents(): Student[] {
  const list: Student[] = [];
  for (let i = 0; i < 100; i++) {
    const first = FIRST_NAMES[i % 50];
    const last = i < 50 ? LAST_NAMES[i % 20] : LAST_NAMES[(i + 7) % 20];
    list.push({
      id: `stu-${String(i + 1).padStart(3, "0")}`,
      name: `${first} ${last}`,
      rollNo: `STU-2026-${String(i + 1).padStart(3, "0")}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i + 1}@chitkara.edu.in`,
      department: DEPARTMENTS[i % DEPARTMENTS.length],
      year: i % 3 === 0 ? "3rd year" : i % 3 === 1 ? "2nd year" : "4th year",
      campus: CAMPUSES[0],
    });
  }
  return list;
}

export function createSeedState(): AppState {
  const students = makeStudents();
  const today = todayISO();
  const now = Date.now();

  const registered = students.map((s) => s.id);
  const confirmed = students.slice(0, 80).map((s) => s.id);

  const forecast = buildForecast({
    registrations: 100,
    confirmations: 80,
    category: "Hackathon",
    startTime: "11:00",
    endTime: "19:00",
    collectionTime: "13:00",
    comparables: COMPARABLES,
    maxExtraCapacity: 25,
  });

  const mainEvent: FestEvent = {
    id: DEMO_EVENT_ID,
    name: "Chitkara Tech Hackathon 2026",
    category: "Hackathon",
    campus: CAMPUSES[0],
    date: today,
    checkInTime: "11:00",
    startTime: "11:00",
    endTime: "19:00",
    expectedRegistrations: 100,
    confirmedAttendees: 80,
    mealType: "Veg",
    mealName: "Veg Meal Box",
    guaranteedMeals: 60,
    flexibleCapacity: 20,
    mealPrice: 100,
    reservationFee: 200,
    spendingLimit: 9000,
    collectionTime: "13:00",
    lockDeadline: "12:00",
    restaurantId: DEMO_RESTAURANT_ID,
    menuItems: [
      { name: "Rajma Chawal", type: "Veg" },
      { name: "Paneer Butter Masala", type: "Veg" },
      { name: "Tawa Roti (3 pcs)", type: "Veg" },
      { name: "Garden Salad", type: "Veg" },
      { name: "Gulab Jamun", type: "Veg" },
    ],
    status: "confirmed",
    restaurantAck: "accepted",
    finalQuantity: null,
    lockedAt: null,
    kitchenStatus: "awaiting",
    deadlineMissed: false,
    forecast,
    registeredStudentIds: registered,
    confirmedStudentIds: confirmed,
    createdAt: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
    image: "/food/veg-meal-box.jpg",
  };

  const workshopEvent: FestEvent = {
    ...mainEvent,
    id: "evt-design-workshop-2025",
    name: "Design Systems Workshop",
    category: "Workshop",
    date: new Date(now - 1000 * 60 * 60 * 24 * 12).toISOString().slice(0, 10),
    startTime: "10:00",
    endTime: "16:00",
    collectionTime: "13:30",
    expectedRegistrations: 60,
    confirmedAttendees: 48,
    guaranteedMeals: 24,
    flexibleCapacity: 6,
    mealPrice: 90,
    reservationFee: 150,
    spendingLimit: 4000,
    restaurantId: "rest-chai-unit",
    mealName: "Snack Box",
    image: "/food/chole-bhature.jpg",
    status: "completed",
    finalQuantity: 26,
    lockedAt: new Date(now - 1000 * 60 * 60 * 24 * 13).toISOString(),
    kitchenStatus: "completed",
    registeredStudentIds: students.slice(0, 62).map((s) => s.id),
    confirmedStudentIds: students.slice(0, 48).map((s) => s.id),
    forecast: { ...forecast, predicted: 30, lower: 27, upper: 33, registrations: 60, confirmations: 48 },
  };

  const culturalEvent: FestEvent = {
    ...mainEvent,
    id: "evt-cultural-fest-2025",
    name: "Chitkara Cultural Fest — Day 2",
    category: "Cultural Fest",
    date: new Date(now - 1000 * 60 * 60 * 24).toISOString().slice(0, 10),
    startTime: "12:00",
    endTime: "21:00",
    collectionTime: "14:00",
    expectedRegistrations: 90,
    confirmedAttendees: 72,
    guaranteedMeals: 40,
    flexibleCapacity: 10,
    mealPrice: 100,
    reservationFee: 200,
    spendingLimit: 5600,
    restaurantId: "rest-punjab-rasoi",
    mealName: "Paneer Wrap Box",
    image: "/food/paneer-wrap.jpg",
    status: "completed",
    finalQuantity: 46,
    lockedAt: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
    kitchenStatus: "completed",
    registeredStudentIds: students.slice(10, 100).map((s) => s.id),
    confirmedStudentIds: students.slice(10, 82).map((s) => s.id),
    forecast: { ...forecast, predicted: 61, lower: 57, upper: 65, registrations: 90, confirmations: 72 },
  };

  const checkIns: CheckIn[] = [];
  const tickets: MealTicket[] = [];

  const seededCheckIns = [
    { index: 1, at: "10:54", meal: "collect" as const },
    { index: 2, at: "10:58", meal: "collect" as const },
    { index: 3, at: "11:03", meal: "skip" as const },
    { index: 4, at: "11:07", meal: "collect" as const },
  ];

  seededCheckIns.forEach((row, i) => {
    const student = students[row.index];
    const at = atTime(today, row.at).toISOString();
    const checkIn: CheckIn = {
      id: `chk-seed-${i + 1}`,
      eventId: DEMO_EVENT_ID,
      studentId: student.id,
      at,
      meal: row.meal,
      mealAt: at,
      method: i % 2 === 0 ? "qr-scan" : "manual",
    };
    checkIns.push(checkIn);
    if (row.meal === "collect") {
      tickets.push({
        id: `tkt-seed-${i + 1}`,
        eventId: DEMO_EVENT_ID,
        studentId: student.id,
        token: `FF-${["K4M2P", "T9XQ3", "R7B1N"][tickets.length]}`,
        issuedAt: at,
        status: "valid",
        redeemedAt: null,
        source: "event",
      });
    }
  });

  const offers: Offer[] = [
    {
      id: "off-seed-1",
      eventId: culturalEvent.id,
      restaurantId: "rest-punjab-rasoi",
      title: "Paneer Tikka Wrap Box",
      mealType: "Veg",
      description: "Two paneer tikka wraps, mint chutney, masala fries and a sweet lassi.",
      originalPrice: 110,
      price: 75,
      slots: 6,
      slotsRemaining: 6,
      pickupStart: "13:15",
      pickupEnd: "14:15",
      expiresAt: new Date(now + 1000 * 60 * 90).toISOString(),
      status: "live",
      createdAt: new Date(now - 1000 * 60 * 40).toISOString(),
      image: "/food/paneer-wrap.jpg",
      releasedFromCapacity: true,
    },
  ];

  const activity: ActivityItem[] = [
    {
      id: "act-1",
      at: new Date(now - 1000 * 60 * 12).toISOString(),
      role: "student",
      kind: "meal",
      text: "Meera Sharma chose “I’ll collect lunch” at check-in",
      meta: "Chitkara Tech Hackathon 2026",
    },
    {
      id: "act-2",
      at: new Date(now - 1000 * 60 * 18).toISOString(),
      role: "system",
      kind: "checkin",
      text: "Kabir Bhatia checked in with a QR scan",
      meta: "Gate desk · Manual fallback",
    },
    {
      id: "act-3",
      at: new Date(now - 1000 * 60 * 26).toISOString(),
      role: "restaurant",
      kind: "ack",
      text: "Campus Kitchen Co. accepted the flexible booking",
      meta: "60 guaranteed + 20 reserved capacity",
    },
    {
      id: "act-4",
      at: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
      role: "organiser",
      kind: "event",
      text: "Booking created at ₹6,200 commitment",
      meta: "Chitkara Tech Hackathon 2026",
    },
  ];

  return {
    version: APP_VERSION,
    role: "organiser",
    campus: CAMPUSES[0],
    currentStudentId: DEMO_STUDENT_ID,
    currentRestaurantId: DEMO_RESTAURANT_ID,
    students,
    restaurants: RESTAURANTS,
    comparables: COMPARABLES,
    events: [mainEvent, culturalEvent, workshopEvent],
    checkIns,
    tickets,
    offers,
    orders: [],
    activity,
    notifications: [
      {
        id: "ntf-1",
        at: new Date(now - 1000 * 60 * 12).toISOString(),
        title: "Meal requests updating",
        body: "3 lunch requests recorded for Chitkara Tech Hackathon 2026.",
        read: false,
        role: "organiser",
        tone: "info",
      },
      {
        id: "ntf-2",
        at: new Date(now - 1000 * 60 * 26).toISOString(),
        title: "Booking acknowledged",
        body: "Campus Kitchen Co. confirmed 60 meals and reserved 20 extra slots.",
        read: false,
        role: "organiser",
        tone: "success",
      },
      {
        id: "ntf-3",
        at: new Date(now - 1000 * 60 * 90).toISOString(),
        title: "Final quantity deadline",
        body: "Lock the final meal count before 12:00 PM to avoid a shortfall.",
        read: false,
        role: "organiser",
        tone: "warn",
      },
    ],
  };
}
