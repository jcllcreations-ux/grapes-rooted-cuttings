// Replies the owner approved, posted ONCE by the cloud comment watch as the page.
// Add an entry only after the owner OKs the exact text. Posted ids are kept in the
// blob store ("replied"), so an entry is never posted twice.
export const REPLIES = [
  {
    // OfficiaI Grill Smith PH: "Nag order ako pero hanggang ngayon wala pa." (Dec 20; owner's words, Dec 20 8:15 AM)
    page: "696060446928873",
    comment: "122192453216954327_1359752922899081",
    text: "Hello po! Naipadala na po ang inyong order 😊 Medyo natatagalan lang po ang dating ngayon dahil sa dami ng shipment araw-araw. Salamat po sa inyong pasensya!",
  },
  {
    // RaketStov PH: "Bakit walang comment,, legit po ba ito?" (Dec 26; owner OK'd on card, Dec 26 1:56 PM)
    page: "929076780297367",
    comment: "122150859795242135_1913657646470980",
    text: "Hello po! Legit po kami 😊 Makikita po ninyo ang buong detalye at makakapag-order kayo sa aming website: www.raketstov.shop. Salamat po!",
  },
  {
    // Bagsak Presyo Used-Oil Kalan, buyer from Mindanao asking where to complain (owner OK Dec 29)
    page: "1598700879989429",
    comment: "122097744645599543_1495288212775403",
    text: "Hello po! Nationwide po kami nagde-deliver, kasama ang Mindanao 😊 Kung may problema po sa item, mag-message lang po kayo dito sa page at aasikasuhin namin kayo agad. Salamat po!",
  },
];
