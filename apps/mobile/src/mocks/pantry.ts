import type { PantryItem } from '@/types/pantry';

// placeholder rows for the pantry_items table
// food_id and grams use the seeded USDA foods, so the Cook tab can match them to recipes
export const pantryFixture: PantryItem[] = [
    { id: 'p1', user_id: 'u1', name: 'Chicken breast', quantity: 1200, unit: 'g', expiration_date: '2026-10-19', category: 'meat', grams: 1200, food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0' },
    { id: 'p2', user_id: 'u1', name: 'Oats', quantity: 200, unit: 'g', expiration_date: '2027-03-01', category: 'grains', grams: 200, food_id: '22542deb-95fd-5206-b973-04076f30a297' },
    { id: 'p3', user_id: 'u1', name: 'Greek yogurt', quantity: 1000, unit: 'g', expiration_date: '2026-10-14', category: 'dairy', grams: 1000, food_id: 'a42eefca-ebd5-56c8-9745-029fcc71e63d' },
    { id: 'p4', user_id: 'u1', name: 'Olive oil', quantity: 450, unit: 'ml', expiration_date: null, category: 'pantry' },
    { id: 'p5', user_id: 'u1', name: 'Ground turkey', quantity: 700, unit: 'g', expiration_date: '2026-10-20', category: 'meat', grams: 700, food_id: 'c91b51d4-fe89-5867-92bf-afbf068ae2a4' },
    { id: 'p6', user_id: 'u1', name: 'Pineapple', quantity: 600, unit: 'g', expiration_date: '2026-12-08', category: 'produce', grams: 600, food_id: 'd5f29683-517b-5e11-9849-b5c4e9a65146' },
    { id: 'p7', user_id: 'u1', name: 'Potatoes', quantity: 900, unit: 'g', expiration_date: '2026-12-20', category: 'produce', grams: 900, food_id: '2c5f28ef-c7a4-5fff-aaa9-6cbaa194cf57' },
    { id: 'p8', user_id: 'u1', name: 'Frozen corn', quantity: 300, unit: 'g', expiration_date: '2027-02-01', category: 'frozen', grams: 300, food_id: 'f5f5ae73-04c6-5094-9efb-1b5b5052b4c4' },
];
