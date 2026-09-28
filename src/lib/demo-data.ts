export type Urgency = "Urgent" | "High" | "Normal" | "Low";
export type LeadStatus =
  | "New"
  | "Review"
  | "Qualified"
  | "Booked"
  | "Escalated"
  | "Closed";

export interface Lead {
  id: string;
  name: string;
  phone: string;
  service: string;
  zip: string;
  urgency: Urgency;
  status: LeadStatus;
  value: number;
  receivedAt: string;
}

export const leads: Lead[] = [
  { id: "L-1042", name: "Marcus Reed", phone: "(404) 555-0132", service: "AC not cooling", zip: "30301", urgency: "Urgent", status: "Review", value: 1850, receivedAt: "12 min ago" },
  { id: "L-1041", name: "Priya Nair", phone: "(404) 555-0188", service: "No heat", zip: "30324", urgency: "High", status: "Qualified", value: 2400, receivedAt: "38 min ago" },
  { id: "L-1040", name: "Leo Whitman", phone: "(770) 555-0104", service: "Duct cleaning", zip: "30308", urgency: "Normal", status: "Booked", value: 480, receivedAt: "1 hr ago" },
  { id: "L-1039", name: "Dana Cole", phone: "(678) 555-0161", service: "Filter change", zip: "30315", urgency: "Low", status: "New", value: 120, receivedAt: "2 hr ago" },
  { id: "L-1038", name: "Noah Patel", phone: "(404) 555-0148", service: "AC not cooling", zip: "30309", urgency: "Urgent", status: "Escalated", value: 1400, receivedAt: "3 hr ago" },
  { id: "L-1037", name: "Grace Kim", phone: "(770) 555-0177", service: "Heating repair", zip: "30342", urgency: "High", status: "Escalated", value: 850, receivedAt: "4 hr ago" },
  { id: "L-1036", name: "Ben Carter", phone: "(678) 555-0112", service: "Filter replacement", zip: "30319", urgency: "Low", status: "Booked", value: 120, receivedAt: "5 hr ago" },
  { id: "L-1035", name: "Maria Reyes", phone: "(404) 555-0134", service: "AC tune-up", zip: "30306", urgency: "Normal", status: "Qualified", value: 350, receivedAt: "6 hr ago" },
  { id: "L-1034", name: "David Kim", phone: "(770) 555-0189", service: "Furnace rattling", zip: "30328", urgency: "High", status: "Review", value: 620, receivedAt: "Yesterday" },
  { id: "L-1033", name: "Sandra Osei", phone: "(678) 555-0145", service: "Thermostat install", zip: "30312", urgency: "Normal", status: "Closed", value: 275, receivedAt: "Yesterday" },
  { id: "L-1032", name: "Tom Bradley", phone: "(404) 555-0120", service: "Water heater flush", zip: "30318", urgency: "Low", status: "New", value: 190, receivedAt: "Yesterday" },
  { id: "L-1031", name: "Alicia Fuentes", phone: "(770) 555-0156", service: "Full system quote", zip: "30305", urgency: "High", status: "Qualified", value: 6800, receivedAt: "2 days ago" },
];

export interface ChatMessage {
  from: "customer" | "ai";
  text: string;
  time: string;
}

export interface Conversation {
  id: string;
  customer: string;
  phone: string;
  channel: "Missed call text-back" | "Web chat" | "After-hours call";
  lastActive: string;
  summary: string;
  outcome: "Booked" | "Qualified" | "Escalated" | "In progress";
  messages: ChatMessage[];
}

export const conversations: Conversation[] = [
  {
    id: "C-208",
    customer: "Maria Reyes",
    phone: "(404) 555-0134",
    channel: "Missed call text-back",
    lastActive: "3 min ago",
    summary: "Wants an AC tune-up this weekend.",
    outcome: "Qualified",
    messages: [
      { from: "customer", text: "Hi, I called earlier — I'd like to book an AC tune-up this weekend if possible.", time: "9:41 AM" },
      { from: "ai", text: "Hi Maria, this is the Demo Air HVAC assistant. Happy to help! I have Saturday at 9 AM or 1 PM open — which works best for you?", time: "9:41 AM" },
      { from: "customer", text: "Saturday at 9 works great.", time: "9:43 AM" },
      { from: "ai", text: "Perfect — I've noted Saturday at 9 AM for an AC tune-up at your address in 30306. Our standard tune-up is $129. Can you confirm your street address?", time: "9:43 AM" },
    ],
  },
  {
    id: "C-207",
    customer: "David Kim",
    phone: "(770) 555-0189",
    channel: "After-hours call",
    lastActive: "1 hr ago",
    summary: "Furnace making a loud rattling noise; asked about cost.",
    outcome: "In progress",
    messages: [
      { from: "customer", text: "My furnace is making a loud rattling noise. What's the cost to fix it?", time: "8:12 AM" },
      { from: "ai", text: "Thanks for reaching out, David. Rattling is often a loose blower panel or motor mount. A diagnostic visit is $95, which is applied to the repair if you proceed. Would you like me to schedule one?", time: "8:13 AM" },
      { from: "customer", text: "Maybe. How soon could someone come out?", time: "8:15 AM" },
      { from: "ai", text: "We have openings tomorrow at 10 AM and 2 PM in the 30328 area. Shall I hold one for you?", time: "8:15 AM" },
    ],
  },
  {
    id: "C-206",
    customer: "Noah Patel",
    phone: "(404) 555-0148",
    channel: "Missed call text-back",
    lastActive: "3 hr ago",
    summary: "AC not cooling with a newborn at home — flagged as emergency.",
    outcome: "Escalated",
    messages: [
      { from: "customer", text: "Our AC stopped cooling and we have a 3-week-old baby. It's 89° inside.", time: "6:02 AM" },
      { from: "ai", text: "I'm sorry, Noah — that sounds urgent. Given the indoor temperature and a newborn at home, I'm flagging this as an emergency and alerting the on-call technician right now. Someone will call you within 15 minutes.", time: "6:02 AM" },
    ],
  },
  {
    id: "C-205",
    customer: "Leo Whitman",
    phone: "(770) 555-0104",
    channel: "Web chat",
    lastActive: "Yesterday",
    summary: "Booked a duct cleaning for Friday afternoon.",
    outcome: "Booked",
    messages: [
      { from: "customer", text: "How much is a whole-house duct cleaning?", time: "4:20 PM" },
      { from: "ai", text: "Hi Leo! Whole-house duct cleaning for a typical home in 30308 runs $450–$520 depending on vent count. Would you like a firm quote scheduled?", time: "4:20 PM" },
      { from: "customer", text: "Sure, Friday afternoon if you have it.", time: "4:24 PM" },
      { from: "ai", text: "Done — Friday between 1 and 4 PM. You'll get a confirmation text shortly. Anything else I can help with?", time: "4:25 PM" },
    ],
  },
];

export interface Appointment {
  id: string;
  customer: string;
  service: string;
  date: string;
  window: string;
  address: string;
  status: "Confirmed" | "Pending" | "Completed";
  value: number;
  source: "AI booked" | "Staff booked";
}

export const appointments: Appointment[] = [
  { id: "A-330", customer: "Maria Reyes", service: "AC tune-up", date: "Sat, Jun 14", window: "9:00 – 11:00 AM", address: "814 Myrtle St NE, 30306", status: "Confirmed", value: 129, source: "AI booked" },
  { id: "A-329", customer: "Leo Whitman", service: "Duct cleaning", date: "Fri, Jun 13", window: "1:00 – 4:00 PM", address: "22 Peachtree Hills Ave, 30308", status: "Confirmed", value: 480, source: "AI booked" },
  { id: "A-328", customer: "Ben Carter", service: "Filter replacement", date: "Fri, Jun 13", window: "10:00 AM – 12:00 PM", address: "3011 North Druid Hills Rd, 30319", status: "Confirmed", value: 120, source: "AI booked" },
  { id: "A-327", customer: "Priya Nair", service: "Heating diagnostic", date: "Mon, Jun 16", window: "8:00 – 10:00 AM", address: "910 Lenox Park Blvd, 30324", status: "Pending", value: 95, source: "AI booked" },
  { id: "A-326", customer: "Alicia Fuentes", service: "Full system estimate", date: "Tue, Jun 17", window: "2:00 – 4:00 PM", address: "77 Peachtree Pl NW, 30305", status: "Pending", value: 6800, source: "Staff booked" },
  { id: "A-325", customer: "Sandra Osei", service: "Thermostat install", date: "Wed, Jun 11", window: "9:00 – 11:00 AM", address: "455 Memorial Dr SE, 30312", status: "Completed", value: 275, source: "AI booked" },
];

export interface Escalation {
  id: string;
  customer: string;
  phone: string;
  reason: string;
  detail: string;
  urgency: Urgency;
  status: "Open" | "In progress" | "Resolved";
  raisedAt: string;
}

export const escalations: Escalation[] = [
  { id: "E-41", customer: "Noah Patel", phone: "(404) 555-0148", reason: "Emergency: no cooling, newborn at home", detail: "Indoor temp 89°F. AI flagged as emergency per emergency rules and promised a callback within 15 minutes.", urgency: "Urgent", status: "Open", raisedAt: "6:02 AM" },
  { id: "E-40", customer: "Grace Kim", phone: "(770) 555-0177", reason: "Pricing question outside approved range", detail: "Customer asked for a discount on a compressor replacement. AI does not have approved pricing authority and escalated for a human quote.", urgency: "High", status: "In progress", raisedAt: "Yesterday" },
  { id: "E-39", customer: "Marcus Reed", phone: "(404) 555-0132", reason: "Customer requested a human", detail: "Customer asked twice to speak with a person about a recurring AC issue from a prior visit.", urgency: "High", status: "Open", raisedAt: "12 min ago" },
  { id: "E-38", customer: "Ron Delgado", phone: "(678) 555-0199", reason: "Address outside service area", detail: "ZIP 30080 is outside the configured service area. Customer asked whether an exception is possible.", urgency: "Normal", status: "Resolved", raisedAt: "2 days ago" },
];

export const businessSettings = {
  name: "Demo Air HVAC",
  phone: "(404) 555-0100",
  email: "office@demoairhvac.com",
  address: "1200 Howell Mill Rd NW, Atlanta, GA 30318",
  serviceArea: ["30301", "30305", "30306", "30308", "30309", "30312", "30315", "30318", "30319", "30324", "30328", "30342"],
  services: [
    { name: "AC repair", price: "$95 diagnostic + parts/labor" },
    { name: "AC tune-up", price: "$129 flat" },
    { name: "Heating repair", price: "$95 diagnostic + parts/labor" },
    { name: "Duct cleaning", price: "$450–$520" },
    { name: "Filter replacement", price: "$120 flat" },
    { name: "Thermostat install", price: "$275 flat" },
    { name: "Full system replacement", price: "Custom quote (from $6,500)" },
  ],
  hours: [
    { day: "Monday – Friday", time: "7:00 AM – 6:00 PM" },
    { day: "Saturday", time: "8:00 AM – 2:00 PM" },
    { day: "Sunday", time: "Closed (AI handles calls)" },
  ],
  emergencies: [
    "No cooling with indoor temp above 85°F",
    "No heat with outdoor temp below 32°F",
    "Gas smell or carbon monoxide alarm",
    "Water leaking from HVAC equipment",
    "Infant, elderly, or medical need in the home",
  ],
};

export const dashboardStats = {
  newLeads: 48,
  qualifiedLeads: 31,
  bookedAppointments: 19,
  escalations: 3,
  recoveredRevenue: 4820,
};

export const recentActivity = [
  { id: 1, tone: "emerald" as const, text: "AI booked Duct Cleaning with Leo Whitman", time: "2m" },
  { id: 2, tone: "tomato" as const, text: "Escalated frozen AC line for review", time: "9m" },
  { id: 3, tone: "cobalt" as const, text: "New lead from (404) 555-0117", time: "14m" },
  { id: 4, tone: "emerald" as const, text: "Maria Reyes confirmed Saturday tune-up", time: "31m" },
];
