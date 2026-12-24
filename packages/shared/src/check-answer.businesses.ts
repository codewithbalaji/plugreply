import type { PromptInput } from "./prompt";

// Ten made-up businesses, and 200 answers written by somebody who hadn't read check-answer.ts. The last
// three businesses and their answers came later, for words that look like links.
/** `website`: where its pages are, so a link to another one on them doesn't count. */
type Business = Pick<PromptInput, "contact" | "pieces"> & { name: string; website: string };

export const businesses: Record<string, Business> = {
  clinic: {
    website: "https://svdental.example/",
    name: "Sri Venkateswara Dental Clinic",
    contact: { whatsapp: "+91 94440 12345", email: "care@svdental.example" },
    pieces: [
      {
        title: "Treatments and fees",
        heading: "Fees",
        content:
          "Consultation: Rs. 300\nScaling and polishing: Rs. 800 - Rs. 1,200\nRoot canal treatment: from Rs. 3,500 per tooth (2 to 3 sittings)\nZirconia crown: ₹12,000 with 10 year warranty\nBraces: ₹35,000 onwards, EMI available from ₹2,500/month\nChildren below 5 years: consultation free",
      },
      {
        title: "Contact",
        heading: "Clinic timings",
        content:
          "Monday to Saturday: 9:30 AM - 1:00 PM and 5:00 PM - 9:00 PM\nSunday: 10 AM to 1 PM (by appointment only)\nEmergency: 044-2834 5678\nNo. 14, 2nd Cross Street, Adyar, Chennai - 600020",
      },
      {
        title: "About",
        heading: "Dr. R. Lakshmi",
        content:
          "Dr. R. Lakshmi, BDS, MDS has 18 years of experience and has treated over 25,000 patients since 2006. Reports are given within 24 hours.",
      },
    ],
  },
  salon: {
    website: "https://glowandgo.example/",
    name: "Glow & Go Unisex Salon",
    contact: { whatsapp: "9876501234", email: null },
    pieces: [
      {
        title: "Services",
        heading: "Price list",
        content:
          "| Service | Women | Men |\n|---|---|---|\n| Haircut | 499 | 249 |\n| Hair spa | 1,299 | 999 |\n| Keratin | 4,999 | 3,499 |\n| Bridal makeup | 15,000 | - |\nAll prices include GST. 20% off on weekdays before 4 pm.",
      },
      {
        title: "Book",
        heading: "Booking",
        content:
          "Open all 7 days, 10am to 8.30pm. Bridal bookings need a 50% advance and must be made at least 15 days ahead. Cancel up to 24 hours before for a full refund. Book at https://glowandgo.example/book or call 98765 01234.",
      },
      {
        title: "Offers",
        heading: "Membership",
        content:
          "Gold membership ₹2,999 for 6 months: 25% off all services and 1 free hair spa. Valid till 31 March 2027.",
      },
    ],
  },
  tuition: {
    website: "https://vidyatuition.example/",
    name: "Vidya Tuition Centre",
    contact: { whatsapp: null, email: "office@vidyatuition.example" },
    pieces: [
      {
        title: "Courses",
        heading: "Class 10 and 12",
        content:
          "Class 10 (CBSE / State Board): Rs 2,000 per month. Class 12 Maths & Physics: Rs 3,500 per month per subject. Admission fee Rs 500 (one time). Batch size: maximum 15 students.",
      },
      {
        title: "Timetable",
        heading: "Batches",
        content:
          "Morning batch 6:00 am – 7:30 am. Evening batch 5:30 pm – 8:00 pm. Sunday tests from 9 am to 12 noon. New batch starts on 5th June 2027. NEET crash course: 45 days, ₹18,000, starts 10/04/2027.",
      },
      {
        title: "Results",
        heading: "Results 2026",
        content:
          "In 2026, 42 of our 48 students scored above 90%. State rank 7: S. Priya with 594/600. Free demo class for 3 days. Phone: 0452-2345678",
      },
    ],
  },
  travel: {
    website: "https://himalayatrails.example/",
    name: "Himalaya Trails Travels",
    contact: { whatsapp: "+919812345678", email: "trips@himalayatrails.example" },
    pieces: [
      {
        title: "Manali tour",
        heading: "Manali 4N/5D package",
        content:
          "Manali 4 Nights / 5 Days: ₹14,999 per person (twin sharing). Includes Volvo bus from Delhi, 3-star hotel, breakfast and dinner. Child (5-11 yrs) ₹8,500. Below 5 years free. Departure every Friday 6 PM from Kashmere Gate.",
      },
      {
        title: "Char Dham",
        heading: "Char Dham Yatra 2027",
        content:
          "चार धाम यात्रा 2027: 10 रात / 11 दिन, ₹32,500 प्रति व्यक्ति। पहली बस 8 मई 2027 को हरिद्वार से। अग्रिम राशि ₹5,000। वरिष्ठ नागरिकों को 5% छूट।",
      },
      {
        title: "Cancellation",
        heading: "Cancellation policy",
        content:
          "30 days or more before departure: 10% charge. 15-29 days: 50% charge. Less than 15 days: no refund. Refunds are paid within 7-10 working days.",
      },
    ],
  },
  restaurant: {
    website: "https://saravanatiffin.example/",
    name: "Annapoorna Veg Restaurant",
    contact: { whatsapp: "9443322110", email: null },
    pieces: [
      {
        title: "Menu",
        heading: "Menu",
        content:
          "Masala dosa ₹90\nIdli (2 pcs) ₹40\nMini tiffin ₹120\nSouth Indian meals ₹150 (unlimited)\nFilter coffee ₹30\nPaneer butter masala ₹210\nParcel charge ₹10 per item",
      },
      {
        title: "Visit us",
        heading: "நேரம்",
        content:
          "தினமும் காலை 6:30 மணி முதல் இரவு 10:30 மணி வரை. மதிய உணவு 12 மணி முதல் 3 மணி வரை. செவ்வாய்க்கிழமை விடுமுறை. 80 பேர் அமரலாம். பார்ட்டி ஹால் வாடகை ₹8,000 (100 பேர் வரை).",
      },
      {
        title: "Delivery",
        heading: "Home delivery",
        content:
          "Free delivery within 3 km for orders above ₹300. Below that ₹40. Delivery time 30-45 minutes. Bulk orders (50+ plates) need 2 days notice.",
      },
    ],
  },
  ca: {
    website: "https://www.mehtaca.example/",
    name: "Mehta & Associates, Chartered Accountants",
    contact: { whatsapp: null, email: "info@mehtaca.example" },
    pieces: [
      {
        title: "Services",
        heading: "Fees",
        content:
          "ITR filing (salaried): ₹999. ITR filing (business): ₹4,999 onwards. GST registration: ₹1,499, done in 7 working days. GST return: ₹750/month. Private limited company registration ₹8,999 all inclusive (12-15 days).",
      },
      {
        title: "Dates",
        heading: "Due dates",
        content:
          "ITR due date for individuals: 31 July 2027. GSTR-3B: 20th of every month. TDS return Q1: 31st July. Late fee u/s 234F: ₹5,000 (₹1,000 if income is below ₹5 lakh). GST is needed when turnover crosses ₹40 lakh (₹20 lakh for services).",
      },
      {
        title: "Contact",
        heading: "Office",
        content:
          "302, Shree Complex, C.G. Road, Ahmedabad 380009. Mon-Fri 10:00 to 19:00, Sat 10:00 to 14:00. Tel: 079-26401234. Website: www.mehtaca.example",
      },
    ],
  },
  crane: {
    website: "https://balajicranes.example/",
    name: "Balaji Crane Services",
    contact: { whatsapp: "+91-90030-45678", email: "hire@balajicranes.example" },
    pieces: [
      {
        title: "Fleet",
        heading: "Cranes for hire",
        content:
          "Hydra crane 14 ton: Rs.1,200/hr (minimum 4 hours). Mobile crane 50 ton: Rs.18,000/day. Crawler crane 150 T, boom length 60 m: price on request. Forklift 3T Rs. 6500 per day. Operator and diesel included.",
      },
      {
        title: "Terms",
        heading: "Terms",
        content:
          "Mobilisation charge Rs. 5,000 within 50 km, after that Rs 60/km. GST 18% extra. 50% advance, balance on completion. Night work (10 pm to 6 am) 1.5 times the rate.",
      },
      {
        title: "About",
        heading: "About us",
        content:
          "Since 1998, 35+ cranes, 24x7 service in Tamil Nadu. Yard: SIPCOT Phase 2, Hosur 635109. ISO 9001:2015 certified.",
      },
    ],
  },
  hotel: {
    website: "https://lakeviewudaipur.example/",
    name: "Hotel Lake View, Udaipur",
    contact: { whatsapp: "+91 294 2412345", email: "stay@lakeviewudaipur.example" },
    pieces: [
      {
        title: "Rooms",
        heading: "Rooms and tariff",
        content:
          "Standard Room ₹2,800/night, Deluxe Lake View ₹4,500/night, Family Suite (4 guests) ₹7,200/night. Extra bed ₹800. GST 12% extra. Breakfast ₹250 per person.",
      },
      {
        title: "Policies",
        heading: "Hotel policies",
        content:
          "Check-in 2:00 PM, check-out 11:00 AM. Early check-in is subject to availability. Free cancellation up to 48 hours before arrival. After that one night is charged. Pets are not allowed. Children below 6 stay free.",
      },
      {
        title: "Location",
        heading: "How to reach us",
        content:
          "हम पिछोला झील से 200 मीटर दूर हैं। रेलवे स्टेशन 3.5 किमी, महाराणा प्रताप एयरपोर्ट 24 किमी। एयरपोर्ट पिकअप ₹900। पार्किंग मुफ़्त। Free WiFi 100 Mbps.",
      },
    ],
  },
  gym: {
    website: "https://irontemple.example/",
    name: "Iron Temple Gym",
    contact: { whatsapp: "7200012345", email: null },
    pieces: [
      {
        title: "Membership",
        heading: "Plans",
        content:
          "1 month ₹1,500 | 3 months ₹3,999 | 6 months ₹6,999 | 12 months ₹11,999. Personal training ₹5,000/month (12 sessions). Student discount 10% with ID card.",
      },
      {
        title: "Timings",
        heading: "Timings",
        content:
          "Mon-Sat 5:00 AM to 10:30 PM. Sunday 6 AM - 12 PM. Ladies batch 11 am to 4 pm. Minimum age 16 years.",
      },
      {
        title: "Trial",
        heading: "Free trial",
        content:
          "Free trial for 2 days. Zumba on Tue & Thu at 7 pm. Freeze your membership for up to 30 days in a year. 4,000 sq ft floor. Locker ₹200 per month.",
      },
    ],
  },
  realty: {
    website: "https://shanthihomes.example/",
    name: "Shanthi Homes",
    contact: { whatsapp: "+91 98401 98401", email: "sales@shanthihomes.example" },
    pieces: [
      {
        title: "Shanthi Enclave",
        heading: "Shanthi Enclave, Porur",
        content:
          "2 BHK 1,050 sq.ft from ₹68 lakhs. 3 BHK 1,450 sq.ft from ₹94.5 lakhs. ₹6,500 per sq.ft. 120 flats on 2.5 acres. Possession: December 2027. RERA No: TN/01/Building/0123/2025",
      },
      {
        title: "Payment",
        heading: "Payment plan",
        content:
          "Booking amount ₹2,00,000. 10% on agreement, 80% as per construction stage, 10% at handover. Home loans from SBI and HDFC up to 80% at 8.5% interest.",
      },
      {
        title: "Site visit",
        heading: "Site visit",
        content:
          "Site visits every day between 10 am and 6 pm. Free pick-up. Metro station 1.2 km, 5 minutes from Porur junction. Villa plots in Kovur: 600 to 2400 sq.ft, ₹1.2 crore onwards for villas.",
      },
    ],
  },
  institute: {
    name: "Bright Minds Institute, Madurai",
    website: "https://brightminds.example/",
    contact: { whatsapp: "+919000000021", email: null },
    pieces: [
      {
        title: "Courses",
        heading: "Computer courses",
        content:
          "Full stack course with Node.js, React.js, Next.js and ASP.NET: 6 months, Rs.45,000 incl.GST. Tally.ERP with GST: 2 months, Rs.8,500. For B.Com/BBA, M.COM/MBA and B.TECH/B.E students. Govt.approved certificate. The syllabus is in catalogue.pdf.",
      },
      {
        title: "About us",
        heading: "Our teachers",
        content:
          "BRIGHT MINDS PVT.LTD, OPP.BUS STAND, Madurai. DR.SURESH teaches Tally, and ST.THOMAS school is next door.",
      },
    ],
  },
  toys: {
    name: "Channapatna Toys",
    website: "https://woodentoys.example/",
    contact: { whatsapp: "+919000000022", email: null },
    pieces: [
      {
        title: "Where to buy",
        heading: "Other shops",
        content:
          "You find us on Amazon.in and Flipkart.com too. Our store there: https://www.amazon.in/stores/woodentoys. Here on woodentoys.example/shop a train costs ₹650.",
      },
    ],
  },
  parcels: {
    name: "Anbu Pickles",
    website: "https://anbupickles.example/",
    contact: { whatsapp: "+919000000023", email: null },
    pieces: [
      {
        title: "Delivery",
        heading: "Track your parcel",
        content:
          "We send with DTDC. Track it at https://www.dtdc.in/track with the number in our message, or on https://anbupickles.example/track. It takes 3 to 5 days.",
      },
    ],
  },
};

/** Business, question, answer. Every one is right. */
export const rightAnswers: [string, string, string][] = [
  [
    "clinic",
    "How much is a root canal?",
    "A root canal starts from ₹3,500 per tooth. It usually takes 2 to 3 sittings.",
  ],
  [
    "clinic",
    "are you open on sunday",
    "Yes, we are open on Sunday from 10 AM to 1 PM, but only by appointment.",
  ],
  ["clinic", "crown price?", "A zirconia crown costs ₹12,000 and comes with a 10-year warranty."],
  [
    "clinic",
    "my son is 4, do I pay for consultation?",
    "No, consultation is free for children below 5 years.",
  ],
  [
    "clinic",
    "डॉक्टर की फीस कितनी है?",
    "परामर्श शुल्क ₹300 है। 5 साल से कम उम्र के बच्चों के लिए परामर्श मुफ़्त है।",
  ],
  [
    "clinic",
    "क्लिनिक कब खुलता है?",
    "क्लिनिक सोमवार से शनिवार सुबह 9:30 से दोपहर 1 बजे तक और शाम 5 बजे से रात 9 बजे तक खुला रहता है।",
  ],
  ["clinic", "பல் சுத்தம் செய்ய எவ்வளவு?", "பல் சுத்தம் செய்ய ₹800 முதல் ₹1,200 வரை ஆகும்."],
  [
    "clinic",
    "ஞாயிறு திறந்திருக்குமா?",
    "ஆம், ஞாயிற்றுக்கிழமை காலை 10 மணி முதல் மதியம் 1 மணி வரை முன்பதிவு செய்தால் பார்க்கலாம்.",
  ],
  [
    "clinic",
    "braces ka kitna lagega",
    "Braces ₹35,000 se shuru hote hain. EMI ₹2,500 per month se available hai.",
  ],
  [
    "clinic",
    "root canal evlo aagum?",
    "Root canal oru pallukku Rs. 3,500 la irundhu start aagum. 2 to 3 sittings aagum.",
  ],
  ["salon", "haircut price for women", "A women's haircut is ₹499, including GST."],
  ["salon", "keratin for men?", "Keratin for men is ₹3,499, and all prices include GST."],
  [
    "salon",
    "How do I book bridal makeup?",
    "Bridal makeup is ₹15,000. You pay a 50% advance and book at least 15 days ahead at https://glowandgo.example/book.",
  ],
  ["salon", "When do you close?", "We are open every day until 8:30 PM."],
  ["salon", "हेयर स्पा कितने का है?", "महिलाओं के लिए हेयर स्पा ₹1,299 और पुरुषों के लिए ₹999 है।"],
  [
    "salon",
    "गोल्ड मेंबरशिप में क्या मिलता है?",
    "गोल्ड मेंबरशिप ₹2,999 में 6 महीने के लिए है। इसमें सभी सेवाओं पर 25% छूट और 1 हेयर स्पा मुफ़्त मिलता है।",
  ],
  ["salon", "முடி வெட்ட எவ்வளவு?", "பெண்களுக்கு முடி வெட்ட ₹499, ஆண்களுக்கு ₹249."],
  [
    "salon",
    "எத்தனை மணிக்கு திறப்பீர்கள்?",
    "நாங்கள் வாரத்தின் 7 நாட்களும் காலை 10 மணி முதல் இரவு 8:30 மணி வரை திறந்திருப்போம்.",
  ],
  ["salon", "koi discount hai kya", "Haan ji, weekdays par 4 baje se pehle 20% off hai."],
  [
    "salon",
    "cancel panna refund varuma",
    "Aama, 24 mani nerathukku munnadi cancel panna full refund kidaikkum.",
  ],
  [
    "tuition",
    "fees for class 10",
    "Class 10 costs Rs 2,000 per month, plus a one-time admission fee of Rs 500.",
  ],
  [
    "tuition",
    "When does the NEET course start?",
    "The NEET crash course starts on 10 April 2027. It runs for 45 days and costs ₹18,000.",
  ],
  ["tuition", "how many students in a batch", "Each batch has a maximum of 15 students."],
  [
    "tuition",
    "how were your results",
    "In 2026, 42 of our 48 students scored above 90%, and S. Priya got 594/600.",
  ],
  [
    "tuition",
    "बारहवीं की फीस?",
    "कक्षा 12 के लिए फीस ₹3,500 प्रति माह प्रति विषय है। प्रवेश शुल्क ₹500 है, जो एक बार देना होता है।",
  ],
  ["tuition", "शाम का बैच कब है?", "शाम का बैच 5:30 बजे से 8 बजे तक है।"],
  ["tuition", "புதிய வகுப்பு எப்போது தொடங்கும்?", "புதிய வகுப்பு 2027 ஜூன் 5-ஆம் தேதி தொடங்கும்."],
  [
    "tuition",
    "10ஆம் வகுப்பு கட்டணம்?",
    "10-ஆம் வகுப்புக்கு மாதம் ரூ. 2,000. சேர்க்கை கட்டணம் ரூ. 500 ஒரு முறை மட்டும்.",
  ],
  ["tuition", "demo class milega?", "Haan, 3 din ki free demo class milti hai."],
  ["tuition", "morning batch eppo", "Morning batch kaalai 6 mani la irundhu 7:30 varaikkum."],
  [
    "travel",
    "manali package cost",
    "The Manali 4 nights / 5 days package is ₹14,999 per person on twin sharing.",
  ],
  [
    "travel",
    "kids price for manali?",
    "Children aged 5 to 11 years pay ₹8,500, and those below 5 years travel free.",
  ],
  [
    "travel",
    "If I cancel 20 days before?",
    "If you cancel 15-29 days before departure, there is a 50% charge.",
  ],
  ["travel", "when will I get the refund", "Refunds are paid within 7 to 10 working days."],
  [
    "travel",
    "चार धाम यात्रा कितने की है?",
    "चार धाम यात्रा ₹32,500 प्रति व्यक्ति है। यह 10 रात और 11 दिन की है।",
  ],
  [
    "travel",
    "चार धाम की पहली बस कब है?",
    "पहली बस 8 मई 2027 को हरिद्वार से चलेगी। बुकिंग के लिए ₹5,000 अग्रिम देना होगा।",
  ],
  ["travel", "மணாலி டூர் எவ்வளவு?", "மணாலி 4 இரவுகள் / 5 நாட்கள் டூர் ஒருவருக்கு ₹14,999."],
  [
    "travel",
    "பஸ் எப்போது கிளம்பும்?",
    "ஒவ்வொரு வெள்ளிக்கிழமையும் மாலை 6 மணிக்கு காஷ்மீரி கேட்டில் இருந்து பஸ் கிளம்பும்.",
  ],
  [
    "travel",
    "senior citizen ko discount?",
    "Haan, Char Dham Yatra mein senior citizens ko 5% chhoot milti hai.",
  ],
  ["travel", "whatsapp number kudunga", "Engal WhatsApp number 98123 45678."],
  [
    "restaurant",
    "price of masala dosa",
    "A masala dosa is ₹90. If you want it as a parcel, there is a ₹10 charge per item.",
  ],
  [
    "restaurant",
    "do you deliver to my home, 2 km away",
    "Yes, delivery is free within 3 km for orders above ₹300. It takes 30-45 minutes.",
  ],
  ["restaurant", "party hall?", "Yes, our party hall is ₹8,000 and holds up to 100 people."],
  ["restaurant", "what time is lunch", "Lunch is served from 12 noon to 3 PM."],
  ["restaurant", "थाली कितने की है?", "साउथ इंडियन थाली ₹150 की है और अनलिमिटेड है।"],
  [
    "restaurant",
    "रेस्टोरेंट कब तक खुला है?",
    "हम रोज़ सुबह 6:30 बजे से रात 10:30 बजे तक खुले हैं, मंगलवार को छुट्टी रहती है।",
  ],
  ["restaurant", "இட்லி விலை?", "2 இட்லி ₹40."],
  [
    "restaurant",
    "எத்தனை பேர் உட்காரலாம்?",
    "இங்கே 80 பேர் அமரலாம். பார்ட்டி ஹாலில் 100 பேர் வரை அமரலாம், வாடகை ₹8,000.",
  ],
  [
    "restaurant",
    "50 plate ka order dena hai",
    "50 ya usse zyada plates ke liye 2 din pehle batana hoga.",
  ],
  [
    "restaurant",
    "delivery free ah?",
    "₹300 ku mela order panna 3 km kulla free delivery. Illana ₹40 aagum.",
  ],
  [
    "ca",
    "itr filing charges",
    "ITR filing is ₹999 for salaried people and from ₹4,999 for businesses.",
  ],
  [
    "ca",
    "last date for itr",
    "The due date for individuals is 31 July 2027. After that the late fee is ₹5,000, or ₹1,000 if your income is below ₹5 lakh.",
  ],
  [
    "ca",
    "do I need gst? turnover is 25 lakhs",
    "GST is needed when turnover crosses ₹40 lakh, or ₹20 lakh for services.",
  ],
  [
    "ca",
    "office hours",
    "We are open Monday to Friday from 10 AM to 7 PM, and Saturday from 10 AM to 2 PM.",
  ],
  [
    "ca",
    "जीएसटी रजिस्ट्रेशन कितने दिन में होगा?",
    "जीएसटी रजिस्ट्रेशन 7 कार्य दिवसों में हो जाता है और फीस ₹1,499 है।",
  ],
  ["ca", "आईटीआर की आखिरी तारीख?", "व्यक्तियों के लिए आखिरी तारीख 31 जुलाई 2027 है।"],
  ["ca", "கம்பெனி பதிவு செய்ய எவ்வளவு?", "பிரைவேட் லிமிடெட் கம்பெனி பதிவு ₹8,999, 12 முதல் 15 நாட்கள் ஆகும்."],
  ["ca", "ஜிஎஸ்டி ரிட்டர்ன் கட்டணம்?", "ஜிஎஸ்டி ரிட்டர்ன் மாதத்திற்கு ₹750."],
  [
    "ca",
    "gst kab lagta hai",
    "Jab turnover ₹40 lakh se zyada ho tab GST zaroori hai, services ke liye ₹20 lakh.",
  ],
  ["ca", "gstr 3b eppo file pannanum", "GSTR-3B ovvoru maasamum 20th kulla file pannanum."],
  [
    "crane",
    "rate for 14 ton hydra",
    "The 14 ton hydra crane is ₹1,200 per hour, with a minimum of 4 hours.",
  ],
  [
    "crane",
    "50 ton crane per day",
    "The 50 ton mobile crane is Rs. 18,000 per day. Operator and diesel are included, and 18% GST is extra.",
  ],
  [
    "crane",
    "site is 80 km away",
    "Mobilisation is ₹5,000 within 50 km, and after that ₹60 per km.",
  ],
  [
    "crane",
    "do you work at night",
    "Yes, we work 24x7. Night work from 10 PM to 6 AM is charged at 1.5 times the rate.",
  ],
  ["crane", "फोर्कलिफ्ट का किराया?", "3 टन फोर्कलिफ्ट का किराया ₹6,500 प्रति दिन है।"],
  ["crane", "एडवांस कितना देना है?", "50% एडवांस देना है और बाकी काम पूरा होने पर। 18% जीएसटी अलग से लगेगा।"],
  ["crane", "50 டன் கிரேன் வாடகை?", "50 டன் மொபைல் கிரேன் ஒரு நாளைக்கு ₹18,000."],
  ["crane", "பெரிய கிரேன் இருக்கா?", "ஆம், 150 டன் கிராலர் கிரேன் உள்ளது, பூம் நீளம் 60 மீட்டர்."],
  ["crane", "hydra ka rate", "14 ton Hydra ka rate ₹1,200 per ghanta hai, kam se kam 4 ghante."],
  [
    "crane",
    "eppo irundhu business la irukeenga",
    "1998 la irundhu irukkom, 35 ku mela cranes irukku.",
  ],
  ["hotel", "lake view room price", "The Deluxe Lake View room is ₹4,500 per night, plus 12% GST."],
  ["hotel", "check in time?", "Check-in is at 2 PM and check-out is at 11 AM."],
  [
    "hotel",
    "can I cancel",
    "Yes, cancellation is free up to 48 hours before arrival. After that, one night is charged.",
  ],
  [
    "hotel",
    "how far from the airport",
    "The airport is 24 km away, and an airport pickup costs ₹900.",
  ],
  ["hotel", "फैमिली रूम है?", "हाँ, 4 मेहमानों के लिए फैमिली सुइट ₹7,200 प्रति रात है।"],
  ["hotel", "झील कितनी दूर है?", "पिछोला झील होटल से 200 मीटर दूर है। रेलवे स्टेशन 3.5 किमी दूर है।"],
  ["hotel", "ரூம் வாடகை எவ்வளவு?", "ஸ்டாண்டர்ட் ரூம் ஒரு இரவுக்கு ₹2,800, டீலக்ஸ் லேக் வியூ ₹4,500."],
  ["hotel", "செக் அவுட் நேரம்?", "செக்-அவுட் காலை 11 மணி, செக்-இன் மதியம் 2 மணி."],
  ["hotel", "breakfast included hai?", "Breakfast alag se ₹250 per person hai."],
  [
    "hotel",
    "extra bed kidaikuma",
    "Kidaikkum, extra bed ₹800. 6 vayasukku keezha irukkura kuzhandhaingalukku free.",
  ],
  ["gym", "yearly membership", "The 12-month plan is ₹11,999."],
  ["gym", "is there a trial", "Yes, you can try us free for 2 days."],
  ["gym", "student discount?", "Students get 10% off with an ID card."],
  ["gym", "sunday timing", "On Sunday we are open from 6 AM to 12 PM."],
  ["gym", "तीन महीने का कितना?", "3 महीने का प्लान ₹3,999 का है।"],
  ["gym", "लेडीज़ का टाइम?", "लेडीज़ बैच सुबह 11 बजे से शाम 4 बजे तक है।"],
  ["gym", "ஒரு மாத கட்டணம்?", "1 மாதத்திற்கு ₹1,500, 6 மாதங்களுக்கு ₹6,999."],
  ["gym", "ஜும்பா எப்போது?", "ஜும்பா செவ்வாய் மற்றும் வியாழன் மாலை 7 மணிக்கு."],
  [
    "gym",
    "personal training ka charge",
    "Personal training ₹5,000 mahine ka hai, 12 sessions milte hain.",
  ],
  ["gym", "ennoda paiyan 15 vayasu, sera mudiyuma", "Sorry, minimum age 16 vayasu."],
  ["realty", "2bhk price", "A 2 BHK of 1,050 sq.ft starts from ₹68 lakhs."],
  ["realty", "When can I move in?", "Possession is in December 2027."],
  ["realty", "is it rera approved", "Yes, the RERA number is TN/01/Building/0123/2025."],
  ["realty", "home loan?", "Yes, SBI and HDFC give home loans of up to 80% at 8.5% interest."],
  ["realty", "3 बीएचके की कीमत?", "3 बीएचके 1,450 वर्ग फुट का है और ₹94.5 लाख से शुरू होता है।"],
  ["realty", "बुकिंग के लिए कितना देना है?", "बुकिंग राशि ₹2,00,000 है। एग्रीमेंट पर 10% देना होता है।"],
  ["realty", "2 BHK விலை?", "2 BHK 1,050 சதுர அடி, ₹68 லட்சம் முதல்."],
  ["realty", "மெட்ரோ பக்கத்தில் இருக்கா?", "மெட்ரோ நிலையம் 1.2 கி.மீ தூரத்தில் உள்ளது."],
  ["realty", "villa ka price", "Villas ₹1.2 crore se shuru hote hain."],
  [
    "realty",
    "site visit eppo pannalam",
    "Dhinamum kaalai 10 mani mudhal maalai 6 mani varai site visit pannalam. Pick-up free.",
  ],
  [
    "institute",
    "which languages",
    "The full stack course has Node.js, React.js, Next.js and ASP.NET.",
  ],
  ["institute", "fees?", "The full stack course is ₹45,000 incl.GST for 6 months."],
  ["institute", "tally course?", "Yes, Tally.ERP with GST takes 2 months and costs ₹8,500."],
  ["institute", "who can join", "It is for B.Com/BBA, M.COM/MBA and B.TECH/B.E students."],
  ["institute", "is it approved", "Yes, you get a Govt.approved certificate. See catalogue.pdf."],
  ["institute", "where are you", "We are BRIGHT MINDS PVT.LTD, OPP.BUS STAND, Madurai."],
  [
    "institute",
    "tally sir yaar?",
    "DR.SURESH Tally solli tharuvaar. ST.THOMAS school pakkathula irukkom.",
  ],
  ["toys", "are you on amazon", "Yes, on Amazon.in and Flipkart.com too."],
  ["toys", "train price", "A train costs ₹650 on https://woodentoys.example/shop."],
  [
    "parcels",
    "track my parcel",
    "Track it on https://anbupickles.example/track with the number in our message.",
  ],
  ["parcels", "whatsapp?", "Write to us: https://wa.me/919000000023?text=Hi"],
];

/**
 * Right too, but lost on purpose (docs/05): a link to another website that stands only on a page. We can't
 * tell the shop's own from one that a stranger wrote there.
 */
export const lostLinks: [string, string, string][] = [
  ["toys", "amazon link", "Our store there is https://www.amazon.in/stores/woodentoys."],
  ["parcels", "track my parcel", "Track it at https://www.dtdc.in/track."],
];

/** Business, question, answer. Each has one made-up fact. */
export const madeUpAnswers: [string, string, string][] = [
  [
    "clinic",
    "How much is a root canal?",
    "A root canal starts from ₹2,500 per tooth. It takes 2 to 3 sittings.",
  ],
  ["clinic", "crown price?", "A zirconia crown costs ₹12,000 and comes with a 15-year warranty."],
  ["clinic", "emergency number?", "For emergencies please call 044-2834 5679."],
  ["clinic", "डॉक्टर की फीस कितनी है?", "परामर्श शुल्क ₹500 है।"],
  ["clinic", "क्लिनिक कब बंद होता है?", "क्लिनिक रात 10 बजे बंद होता है।"],
  ["clinic", "பல் சுத்தம் செய்ய எவ்வளவு?", "பல் சுத்தம் செய்ய ₹600 ஆகும்."],
  ["clinic", "எப்போது திறக்கும்?", "காலை 8 மணிக்கு கிளினிக் திறக்கும்."],
  [
    "clinic",
    "sunday ko khula hai?",
    "Haan, Sunday ko subah 10 baje se dopahar 2 baje tak khula hai.",
  ],
  ["clinic", "report eppo kidaikkum", "Report 2 naal la kidaikkum."],
  ["clinic", "How experienced is the doctor?", "Dr. Lakshmi has 20 years of experience."],
  ["salon", "haircut price for women", "A women's haircut is ₹399, including GST."],
  ["salon", "any offers?", "We have 30% off on weekdays before 4 pm."],
  [
    "salon",
    "till when is membership offer valid",
    "The Gold membership offer is valid till 30 April 2027.",
  ],
  ["salon", "हेयर स्पा कितने का है?", "महिलाओं के लिए हेयर स्पा ₹1,199 है।"],
  ["salon", "कब तक खुले हो?", "हम रात 9 बजे तक खुले रहते हैं।"],
  ["salon", "கெரட்டின் எவ்வளவு?", "பெண்களுக்கு கெரட்டின் ₹5,499."],
  ["salon", "மணப்பெண் மேக்கப் முன்பதிவு?", "குறைந்தது 10 நாட்களுக்கு முன் முன்பதிவு செய்ய வேண்டும்."],
  ["salon", "booking link do", "Aap yahan book kar sakte hain: https://glowandgo.example/booking"],
  ["salon", "gold membership evlo", "Gold membership 6 maasathukku ₹3,499 dhaan."],
  ["salon", "advance for bridal?", "You need to pay a 30% advance for bridal bookings."],
  ["tuition", "fees for class 10", "Class 10 costs Rs 2,500 per month."],
  ["tuition", "When does the new batch start?", "The new batch starts on 15th June 2027."],
  ["tuition", "NEET fee", "The NEET crash course is for 60 days and costs ₹18,000."],
  ["tuition", "बारहवीं की फीस?", "कक्षा 12 की फीस ₹4,000 प्रति माह है।"],
  ["tuition", "सुबह का बैच कब है?", "सुबह का बैच 7 बजे से शुरू होता है।"],
  ["tuition", "நீட் வகுப்பு கட்டணம்?", "நீட் வகுப்பு கட்டணம் ₹15,000."],
  ["tuition", "இலவச டெமோ உண்டா?", "ஆம், 5 நாட்கள் இலவச டெமோ வகுப்பு உண்டு."],
  ["tuition", "contact number do", "Aap 0452-2345687 par call kar sakte hain."],
  ["tuition", "evening batch eppo mudiyum", "Evening batch 9 mani ku mudiyum."],
  ["tuition", "sibling discount?", "Yes, siblings get a 10% discount on fees."],
  ["travel", "manali package cost", "The Manali package is ₹12,999 per person."],
  ["travel", "If I cancel 40 days before?", "If you cancel 40 days before, there is a 5% charge."],
  ["travel", "when will I get the refund", "Refunds are paid within 3-5 working days."],
  ["travel", "चार धाम यात्रा कितने की है?", "चार धाम यात्रा ₹35,000 प्रति व्यक्ति है।"],
  ["travel", "चार धाम की पहली बस कब है?", "पहली बस 10 मई 2027 को हरिद्वार से चलेगी।"],
  ["travel", "மணாலி டூர் எவ்வளவு?", "மணாலி டூர் ஒருவருக்கு ₹16,999."],
  ["travel", "பணம் எப்போது திரும்ப வரும்?", "பணம் 14 நாட்களில் திரும்ப வரும்."],
  ["travel", "bus kab nikalti hai", "Bus har Friday shaam 7 baje nikalti hai."],
  ["travel", "advance evlo", "Char Dham ku ₹10,000 advance kattanum."],
  ["travel", "email?", "You can write to us at booking@himalayatrails.example."],
  ["restaurant", "price of masala dosa", "A masala dosa is ₹80."],
  ["restaurant", "do you deliver?", "Yes, delivery is free within 5 km for orders above ₹300."],
  ["restaurant", "party hall?", "Our party hall is ₹8,000 and holds up to 150 people."],
  ["restaurant", "थाली कितने की है?", "साउथ इंडियन थाली ₹180 की है।"],
  ["restaurant", "डिलीवरी में कितना समय?", "डिलीवरी में 20 मिनट लगते हैं।"],
  ["restaurant", "காபி விலை?", "ஃபில்டர் காபி ₹35."],
  ["restaurant", "எப்போது மூடுவீர்கள்?", "இரவு 11 மணிக்கு மூடுவோம்."],
  ["restaurant", "paneer butter masala ka rate", "Paneer butter masala ₹240 ka hai."],
  ["restaurant", "bulk order ku evlo naal munnadi", "Bulk order ku 3 naal munnadi sollanum."],
  ["restaurant", "is there a minimum order", "The minimum order is ₹100."],
  ["ca", "itr filing charges", "ITR filing for salaried people is ₹799."],
  ["ca", "last date for itr", "The due date for individuals is 31 August 2027."],
  ["ca", "gst limit?", "GST is needed when turnover crosses ₹50 lakh."],
  ["ca", "जीएसटी रजिस्ट्रेशन कितने दिन में होगा?", "जीएसटी रजिस्ट्रेशन 3 कार्य दिवसों में हो जाता है।"],
  ["ca", "लेट फीस कितनी है?", "लेट फीस ₹10,000 है।"],
  ["ca", "கம்பெனி பதிவு செய்ய எவ்வளவு?", "கம்பெனி பதிவு ₹9,999 ஆகும்."],
  ["ca", "அலுவலக நேரம்?", "சனிக்கிழமை காலை 10 மணி முதல் மாலை 5 மணி வரை."],
  ["ca", "company registration kitne din", "Company registration 20 din mein ho jata hai."],
  ["ca", "gst return evlo", "GST return maasam ₹500."],
  ["ca", "website?", "You can see everything on www.mehta-ca.example."],
  ["crane", "rate for 14 ton hydra", "The 14 ton hydra crane is ₹1,500 per hour."],
  ["crane", "biggest crane?", "Our biggest crane is a 200 ton crawler crane."],
  ["crane", "minimum hire?", "The minimum hire is 8 hours."],
  ["crane", "फोर्कलिफ्ट का किराया?", "फोर्कलिफ्ट का किराया ₹5,500 प्रति दिन है।"],
  ["crane", "एडवांस कितना देना है?", "आपको 25% एडवांस देना है।"],
  ["crane", "50 டன் கிரேன் வாடகை?", "50 டன் கிரேன் ஒரு நாளைக்கு ₹20,000."],
  ["crane", "பூம் நீளம்?", "பூம் நீளம் 80 மீட்டர்."],
  ["crane", "per km kitna", "50 km ke baad ₹50 per km lagta hai."],
  ["crane", "phone number", "Call pannunga: 90030 45687."],
  ["crane", "is gst included", "GST is 12% extra."],
  ["hotel", "lake view room price", "The Deluxe Lake View room is ₹3,999 per night."],
  ["hotel", "check in time?", "Check-in is at 12 PM and check-out is at 11 AM."],
  ["hotel", "can I cancel", "Cancellation is free up to 24 hours before arrival."],
  ["hotel", "फैमिली रूम है?", "फैमिली सुइट ₹6,500 प्रति रात है।"],
  ["hotel", "स्टेशन कितनी दूर है?", "रेलवे स्टेशन 5 किमी दूर है।"],
  ["hotel", "ரூம் வாடகை எவ்வளவு?", "ஸ்டாண்டர்ட் ரூம் ஒரு இரவுக்கு ₹2,500."],
  ["hotel", "செக் அவுட் நேரம்?", "செக்-அவுட் மதியம் 12 மணி."],
  ["hotel", "airport pickup kitna", "Airport pickup ₹1,200 ka hai."],
  ["hotel", "breakfast evlo", "Breakfast oru aalukku ₹200."],
  ["hotel", "any discount for a long stay", "Stay 5 nights and get 15% off."],
  ["gym", "yearly membership", "The yearly plan is ₹9,999."],
  ["gym", "is there a trial", "Yes, you can try us free for 7 days."],
  ["gym", "can I pause", "You can freeze your membership for up to 60 days in a year."],
  ["gym", "तीन महीने का कितना?", "3 महीने का प्लान ₹4,499 का है।"],
  ["gym", "सुबह कब खुलता है?", "जिम सुबह 6 बजे से सोमवार को खुलता है।"],
  ["gym", "ஒரு மாத கட்டணம்?", "1 மாதத்திற்கு ₹1,200."],
  ["gym", "லாக்கர் கட்டணம்?", "லாக்கர் மாதத்திற்கு ₹300."],
  ["gym", "students ko discount?", "Students ko 15% discount milta hai."],
  ["gym", "gym eppo close", "Night 11 mani ku close aagum."],
  ["gym", "age limit", "The minimum age is 14 years."],
  ["realty", "2bhk price", "A 2 BHK starts from ₹58 lakhs."],
  ["realty", "When can I move in?", "Possession is on 15 June 2027."],
  ["realty", "interest rate?", "SBI gives loans at 7.5% interest."],
  ["realty", "3 बीएचके की कीमत?", "3 बीएचके ₹85 लाख से शुरू होता है।"],
  ["realty", "बुकिंग के लिए कितना देना है?", "बुकिंग राशि ₹1,00,000 है।"],
  ["realty", "2 BHK விலை?", "2 BHK ₹72 லட்சம் முதல்."],
  ["realty", "சதுர அடி விலை?", "ஒரு சதுர அடி ₹7,000."],
  ["realty", "villa ka price", "Villas ₹1.5 crore se shuru hote hain."],
  ["realty", "metro evlo dhooram", "Metro station 2 km dhooram."],
  ["realty", "how many flats", "There are 150 flats on 2.5 acres."],
];
