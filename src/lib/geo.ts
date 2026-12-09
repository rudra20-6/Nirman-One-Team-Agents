/** District → state, using the codes of the India map (@svg-maps/india). Telangana districts are the bulk of the data. */
const TG = ["hyderabad", "medchal-malkajgiri", "rangareddy", "vikarabad", "sangareddy", "medak", "siddipet", "nalgonda", "yadadri bhuvanagiri", "suryapet", "warangal", "hanamkonda", "jangaon", "mahabubabad", "karimnagar", "peddapalli", "jagtial", "rajanna sircilla", "khammam", "bhadradri kothagudem", "mahabubnagar", "wanaparthy", "nagarkurnool", "jogulamba gadwal", "narayanpet", "nizamabad", "kamareddy", "adilabad", "nirmal", "mancherial"];

export const DISTRICT_STATE: Record<string, string> = {
  ...Object.fromEntries(TG.map((d) => [d, "tg"])),
  visakhapatnam: "ap",
  krishna: "ap",
  ntr: "ap",
  guntur: "ap",
  "bengaluru urban": "ka",
  chennai: "tn",
  pune: "mh",
};

export const stateOf = (district: string | null | undefined) => (district ? (DISTRICT_STATE[district.toLowerCase()] ?? null) : null);
