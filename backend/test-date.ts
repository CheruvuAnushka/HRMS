const startDate = new Date(2026, 5, 1);
const endDate = new Date(2026, 6, 0);
let currentDay = new Date(startDate);
const today = new Date();
today.setHours(0, 0, 0, 0);
console.log('today:', today);
console.log('endDate:', endDate);
while (currentDay <= endDate && currentDay <= today) {
  console.log('currentDay:', currentDay);
  currentDay.setDate(currentDay.getDate() + 1);
}
