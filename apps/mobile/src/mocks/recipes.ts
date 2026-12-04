import type { Recipe } from '@/types/recipe';

// 12 of the 88 seeded MyPlate recipes (supabase/seeds/recipe_library.sql), same ids, foods and steps.
// per_serving is worked out from the seeded USDA nutrients, ingredients plus staple foods.
export const recipesFixture: Recipe[] = [
  {
    id: 'a08e5851-f51c-5253-8fca-1134a67b24b2',
    name: 'Pineapple Chicken',
    servings: 5,
    minutes: 33,
    steps: [
      {
        text: 'Cook the chicken in a sprayed pan over low heat with salt and pepper until it starts to brown.',
        minutes: 8,
      },
      {
        text: 'Add the pineapple and a splash of water.',
        minutes: null,
      },
      {
        text: 'Cover and cook until tender.',
        minutes: 15,
      },
      {
        text: 'Serve, over rice if you like.',
        minutes: null,
      },
    ],
    staples: ['1/4 teaspoon salt', '1/8 teaspoon black pepper', '2 us fluid ounces water'],
    source_name: 'Pennsylvania Nutrition Education Network',
    source_url: 'https://www.myplate.gov/recipes/pineapple-chicken',
    per_serving: {
      kcal: 328.9,
      protein_g: 51.6,
      carb_g: 14.9,
      fat_g: 6.1,
    },
    ingredients: [
      {
        id: 'pineapple-chicken-0',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 1134.0,
      },
      {
        id: 'pineapple-chicken-1',
        food_id: 'd5f29683-517b-5e11-9849-b5c4e9a65146',
        food_name: 'Pineapple, raw, all varieties',
        grams: 567.0,
      },
    ],
  },
  {
    id: 'db79a26f-3719-5fa2-8793-9048d6ce19aa',
    name: 'One Pan Potatoes & Chicken',
    servings: 6,
    minutes: 32,
    steps: [
      {
        text: 'Cut the potato and chicken into cubes.',
        minutes: null,
      },
      {
        text: 'Microwave the potatoes until tender.',
        minutes: 9,
      },
      {
        text: 'Brown the chicken in oil over high heat.',
        minutes: 5,
      },
      {
        text: 'Add the potatoes and cook until lightly browned.',
        minutes: 5,
      },
      {
        text: 'Stir in salsa and the corn and heat through.',
        minutes: 3,
      },
    ],
    staples: ['2 tablespoons vegetable oil', '1 cup salsa'],
    source_name:
      'Kentucky Families on the Move: Food and Nutrition Calendar, 2005 University of Kentucky Cooperative Extension Service',
    source_url: 'https://www.myplate.gov/recipes/one-pan-potatoes-chicken',
    per_serving: {
      kcal: 250.5,
      protein_g: 21.9,
      carb_g: 36.6,
      fat_g: 2.5,
    },
    ingredients: [
      {
        id: 'one-pan-potatoes-chicken-0',
        food_id: '2c5f28ef-c7a4-5fff-aaa9-6cbaa194cf57',
        food_name: 'Potatoes, flesh and skin, raw',
        grams: 852.0,
      },
      {
        id: 'one-pan-potatoes-chicken-1',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 453.6,
      },
      {
        id: 'one-pan-potatoes-chicken-2',
        food_id: 'f5f5ae73-04c6-5094-9efb-1b5b5052b4c4',
        food_name:
          "Corn, sweet, yellow, frozen, kernels cut off cob, unprepared (Includes foods for USDA's Food Distribution Program)",
        grams: 258.5,
      },
    ],
  },
  {
    id: '94c38b1c-63c1-5459-bf36-1be709f6a04d',
    name: 'Chicken Rice Salad',
    servings: 4,
    minutes: 10,
    steps: [
      {
        text: 'Toss the lettuce, brown rice, chicken, tomatoes and bell pepper in a large bowl.',
        minutes: null,
      },
      {
        text: 'Dress with olive oil, lemon juice, vinegar, herbs and pepper.',
        minutes: null,
      },
      {
        text: 'Serve right away.',
        minutes: null,
      },
    ],
    staples: [
      '1 tablespoon olive oil',
      '1 lemon, juiced',
      '2 tablespoons vinegar, flavored',
      'hot pepper sauce',
      'Italian herb mix and black pepper to taste',
    ],
    source_name: 'Cooking Demo II Food and Health Communications, Inc.',
    source_url: 'https://www.myplate.gov/recipes/chicken-rice-salad',
    per_serving: {
      kcal: 255.7,
      protein_g: 24.8,
      carb_g: 30.1,
      fat_g: 3.7,
    },
    ingredients: [
      {
        id: 'chicken-rice-salad-0',
        food_id: '928234f3-13da-5a99-ab81-a811855590b3',
        food_name: 'Romaine lettuce',
        grams: 188.0,
      },
      {
        id: 'chicken-rice-salad-1',
        food_id: '9ca78774-79aa-50fa-aa0a-eba2c1dd1afe',
        food_name: 'Brown rice, cooked',
        grams: 404.0,
      },
      {
        id: 'chicken-rice-salad-2',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 372.4,
      },
      {
        id: 'chicken-rice-salad-3',
        food_id: 'a015536f-7d9a-5f9b-9416-beeaf289f2f2',
        food_name: 'Tomato, raw',
        grams: 123.0,
      },
      {
        id: 'chicken-rice-salad-4',
        food_id: 'c14d8913-dfaf-5ec0-843a-786941afae04',
        food_name: 'Peppers, sweet, green, raw',
        grams: 119.0,
      },
    ],
  },
  {
    id: 'df328e3e-2f54-5304-b81c-f01772feefe1',
    name: 'Turkey Meatloaf',
    servings: 5,
    minutes: 35,
    steps: [
      {
        text: 'Heat the oven to 350 °F.',
        minutes: null,
      },
      {
        text: 'Mix the ground turkey, oats, eggs and onion, celery and bell pepper.',
        minutes: null,
      },
      {
        text: 'Press into a loaf pan and bake until cooked through.',
        minutes: 25,
      },
      {
        text: 'Slice and serve.',
        minutes: null,
      },
    ],
    staples: ['1/4 cup ketchup', '2 garlic cloves'],
    source_name:
      'Delicious Heart-Healthy Latino Recipes/ Platillos Latinos Sabrosos y Saludables US Department of Health and Human Services National Heart, Lung, and Blood Institute',
    source_url: 'https://www.myplate.gov/recipes/turkey-meatloaf',
    per_serving: {
      kcal: 197.1,
      protein_g: 20.5,
      carb_g: 10.1,
      fat_g: 8.5,
    },
    ingredients: [
      {
        id: 'turkey-meatloaf-0',
        food_id: 'c91b51d4-fe89-5867-92bf-afbf068ae2a4',
        food_name: 'Turkey, Ground, raw',
        grams: 453.6,
      },
      {
        id: 'turkey-meatloaf-1',
        food_id: '22542deb-95fd-5206-b973-04076f30a297',
        food_name: 'Oats, rolled, dry',
        grams: 40.9,
      },
      {
        id: 'turkey-meatloaf-2',
        food_id: 'e5533b1e-7506-5ae9-82b3-02a174124d2c',
        food_name: 'Egg, whole, raw',
        grams: 50.0,
      },
      {
        id: 'turkey-meatloaf-3',
        food_id: '3a8d620b-3460-5d91-9abb-78c4eface3b2',
        food_name: 'Onion, raw',
        grams: 10.0,
      },
      {
        id: 'turkey-meatloaf-4',
        food_id: '8eefda89-fe0f-50e4-b0ac-0d4d489185cd',
        food_name: 'Celery, raw',
        grams: 80.0,
      },
      {
        id: 'turkey-meatloaf-5',
        food_id: 'c14d8913-dfaf-5ec0-843a-786941afae04',
        food_name: 'Peppers, sweet, green, raw',
        grams: 59.5,
      },
    ],
  },
  {
    id: 'b7cd97d8-5763-5e49-8a9d-7c8f801dc047',
    name: 'Blueberry Baked Oats',
    servings: 4,
    minutes: 38,
    steps: [
      {
        text: 'Heat the oven to 350 °F and grease 4 ramekins.',
        minutes: null,
      },
      {
        text: 'Blend the eggs, oats, milk, baking powder and salt until smooth, then blend in the banana and honey.',
        minutes: null,
      },
      {
        text: 'Fill the ramekins and top with the blueberries.',
        minutes: null,
      },
      {
        text: 'Bake until golden and puffed, then let cool a few minutes.',
        minutes: 28,
      },
      {
        text: 'Serve with a spoon of yogurt.',
        minutes: null,
      },
    ],
    staples: [
      '1 teaspoon baking powder',
      '1/4 teaspoon salt',
      '1 teaspoon vanilla extract',
      '1 tablespoon lemon zest',
    ],
    source_name:
      'Created by U.S. Highbush Blueberry Council, a member of the MyPlate National Strategic Partnership Program',
    source_url: 'https://www.myplate.gov/recipes/blueberry-baked-oats',
    per_serving: {
      kcal: 381.6,
      protein_g: 17.8,
      carb_g: 65.4,
      fat_g: 6.9,
    },
    ingredients: [
      {
        id: 'blueberry-baked-oats-0',
        food_id: 'e5533b1e-7506-5ae9-82b3-02a174124d2c',
        food_name: 'Egg, whole, raw',
        grams: 100.0,
      },
      {
        id: 'blueberry-baked-oats-1',
        food_id: '22542deb-95fd-5206-b973-04076f30a297',
        food_name: 'Oats, rolled, dry',
        grams: 163.6,
      },
      {
        id: 'blueberry-baked-oats-2',
        food_id: 'a4003fd7-df1c-5c1d-9dba-a20628beacdc',
        food_name: 'Milk, 2%',
        grams: 244.0,
      },
      {
        id: 'blueberry-baked-oats-3',
        food_id: 'd85f663d-92bf-5fea-a7f0-0df684ec7373',
        food_name: 'Banana',
        grams: 272.0,
      },
      {
        id: 'blueberry-baked-oats-4',
        food_id: 'c0275664-6924-55a6-b027-7aca096e9a67',
        food_name: 'Blueberries',
        grams: 222.0,
      },
      {
        id: 'blueberry-baked-oats-5',
        food_id: '9bd256da-5e33-51d0-8487-2e87068f5e80',
        food_name: 'Honey',
        grams: 42.0,
      },
      {
        id: 'blueberry-baked-oats-6',
        food_id: 'a42eefca-ebd5-56c8-9745-029fcc71e63d',
        food_name: 'Greek yogurt, nonfat, plain',
        grams: 240.0,
      },
    ],
  },
  {
    id: '82d6073e-9c16-5ed2-96b2-78fae422ac23',
    name: 'Fried Rice with Chicken and Vegetables',
    servings: 6,
    minutes: 25,
    steps: [
      {
        text: 'Stir-fry the brown rice in oil.',
        minutes: 5,
      },
      {
        text: 'Add the carrot, bell pepper, onion and broccoli, soy sauce, pepper and garlic powder and cook until tender, then set aside.',
        minutes: 5,
      },
      {
        text: 'Scramble the eggs in the pan.',
        minutes: 2,
      },
      {
        text: 'Return the rice and vegetables, add the chicken and cook until hot.',
        minutes: 3,
      },
    ],
    staples: [
      '2 tablespoons vegetable oil',
      '2 tablespoons low-sodium soy sauce',
      '1/2 teaspoon black pepper',
      '1 teaspoon garlic powder',
    ],
    source_name:
      'Adapted from Fried Rice , Colorado State University and University of California at Davis. Eating Smart Being Active Recipes.',
    source_url: 'https://www.myplate.gov/recipes/fried-rice-chicken-vegetables',
    per_serving: {
      kcal: 186.2,
      protein_g: 10.4,
      carb_g: 28.9,
      fat_g: 3.1,
    },
    ingredients: [
      {
        id: 'fried-rice-chicken-vegetables-0',
        food_id: '9ca78774-79aa-50fa-aa0a-eba2c1dd1afe',
        food_name: 'Brown rice, cooked',
        grams: 606.0,
      },
      {
        id: 'fried-rice-chicken-vegetables-1',
        food_id: '27f4fe5b-fe78-5957-aebb-f82dc32a5085',
        food_name: 'Carrots, raw',
        grams: 61.0,
      },
      {
        id: 'fried-rice-chicken-vegetables-2',
        food_id: '31cb9db7-ab80-5610-b3d5-15c2d58e3e6d',
        food_name: 'Peppers, sweet, red, raw',
        grams: 59.5,
      },
      {
        id: 'fried-rice-chicken-vegetables-3',
        food_id: '3a8d620b-3460-5d91-9abb-78c4eface3b2',
        food_name: 'Onion, raw',
        grams: 57.5,
      },
      {
        id: 'fried-rice-chicken-vegetables-4',
        food_id: 'b6663efd-e824-5830-b07b-1673c0908f57',
        food_name: 'Broccoli, raw',
        grams: 44.0,
      },
      {
        id: 'fried-rice-chicken-vegetables-5',
        food_id: 'e5533b1e-7506-5ae9-82b3-02a174124d2c',
        food_name: 'Egg, whole, raw',
        grams: 88.0,
      },
      {
        id: 'fried-rice-chicken-vegetables-6',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 139.7,
      },
    ],
  },
  {
    id: 'b4d1c199-3d81-527f-a226-be120a24bafe',
    name: 'Chicken Noodle Soup',
    servings: 6,
    minutes: 58,
    steps: [
      {
        text: 'Simmer the chicken in water until cooked, then shred it.',
        minutes: 25,
      },
      {
        text: 'Add the onion, celery and carrot, salt, pepper and thyme to the pot.',
        minutes: null,
      },
      {
        text: 'Simmer until the vegetables are tender.',
        minutes: 15,
      },
      {
        text: 'Add the noodles and chicken and cook until the noodles are done.',
        minutes: 8,
      },
    ],
    staples: ['1/2 teaspoon salt', '1/4 teaspoon black pepper', 'thyme or sage'],
    source_name:
      'Simply Good Eating Recipe Cards, Vol. 1, 2000 University of Minnesota Cooperative Extension Service',
    source_url: 'https://www.myplate.gov/recipes/chicken-noodle-soup',
    per_serving: {
      kcal: 297.8,
      protein_g: 37.7,
      carb_g: 22.4,
      fat_g: 5.5,
    },
    ingredients: [
      {
        id: 'chicken-noodle-soup-0',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 907.2,
      },
      {
        id: 'chicken-noodle-soup-1',
        food_id: '3a8d620b-3460-5d91-9abb-78c4eface3b2',
        food_name: 'Onion, raw',
        grams: 110.0,
      },
      {
        id: 'chicken-noodle-soup-2',
        food_id: '8eefda89-fe0f-50e4-b0ac-0d4d489185cd',
        food_name: 'Celery, raw',
        grams: 101.0,
      },
      {
        id: 'chicken-noodle-soup-3',
        food_id: '27f4fe5b-fe78-5957-aebb-f82dc32a5085',
        food_name: 'Carrots, raw',
        grams: 216.0,
      },
      {
        id: 'chicken-noodle-soup-4',
        food_id: '02b67250-26a3-572c-974d-a56fc16532f4',
        food_name: 'Noodles, egg, enriched, cooked',
        grams: 395.2,
      },
    ],
  },
  {
    id: '531a71d1-a24c-51c2-867a-7b347184f5f1',
    name: 'Vegetable Soup with Chicken',
    servings: 6,
    minutes: 45,
    steps: [
      {
        text: 'Heat the chicken in water until hot.',
        minutes: 5,
      },
      {
        text: 'Add the corn, peas, carrot and potato.',
        minutes: null,
      },
      {
        text: 'Bring to a boil, then simmer until the vegetables are tender.',
        minutes: 30,
      },
    ],
    staples: ['3 cups water'],
    source_name:
      'A Harvest of Recipes with USDA Foods Adapted from a recipe by Natalie Gibson, San Pasqual Reservation',
    source_url: 'https://www.myplate.gov/recipes/vegetable-soup-chicken',
    per_serving: {
      kcal: 274.5,
      protein_g: 17.1,
      carb_g: 49.7,
      fat_g: 2.0,
    },
    ingredients: [
      {
        id: 'vegetable-soup-chicken-0',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 255.0,
      },
      {
        id: 'vegetable-soup-chicken-1',
        food_id: 'f5f5ae73-04c6-5094-9efb-1b5b5052b4c4',
        food_name:
          "Corn, sweet, yellow, frozen, kernels cut off cob, unprepared (Includes foods for USDA's Food Distribution Program)",
        grams: 300.0,
      },
      {
        id: 'vegetable-soup-chicken-2',
        food_id: '82c576cb-b31d-54c5-8b5e-b892733805b0',
        food_name:
          "Peas, green, frozen, unprepared (Includes foods for USDA's Food Distribution Program)",
        grams: 250.0,
      },
      {
        id: 'vegetable-soup-chicken-3',
        food_id: '27f4fe5b-fe78-5957-aebb-f82dc32a5085',
        food_name: 'Carrots, raw',
        grams: 453.6,
      },
      {
        id: 'vegetable-soup-chicken-4',
        food_id: '2c5f28ef-c7a4-5fff-aaa9-6cbaa194cf57',
        food_name: 'Potatoes, flesh and skin, raw',
        grams: 907.2,
      },
    ],
  },
  {
    id: '3cbfc6f3-9bce-5f76-bbdd-a4f7724e1166',
    name: 'Chicken Casserole',
    servings: 8,
    minutes: 50,
    steps: [
      {
        text: 'Heat the oven to 350 °F.',
        minutes: null,
      },
      {
        text: 'Boil the pasta until tender and drain.',
        minutes: 10,
      },
      {
        text: 'Mix the chicken, tomato sauce, peas and pasta in a baking dish.',
        minutes: null,
      },
      {
        text: 'Top with the cheddar and bake.',
        minutes: 30,
      },
    ],
    staples: [],
    source_name:
      'A Harvest of Recipes with USDA Foods USDA Food Distribution Program on Indian Reservations',
    source_url: 'https://www.myplate.gov/recipes/chicken-casserole',
    per_serving: {
      kcal: 309.8,
      protein_g: 18.1,
      carb_g: 46.3,
      fat_g: 5.3,
    },
    ingredients: [
      {
        id: 'chicken-casserole-0',
        food_id: '6f729149-c071-54eb-8b4b-c1c97e0c31c3',
        food_name: 'Pasta, dry, enriched',
        grams: 453.6,
      },
      {
        id: 'chicken-casserole-1',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 255.0,
      },
      {
        id: 'chicken-casserole-2',
        food_id: '30a12a79-49f2-5294-b8a9-f030c563e88f',
        food_name: 'Tomato products, canned, sauce',
        grams: 227.0,
      },
      {
        id: 'chicken-casserole-3',
        food_id: '82c576cb-b31d-54c5-8b5e-b892733805b0',
        food_name:
          "Peas, green, frozen, unprepared (Includes foods for USDA's Food Distribution Program)",
        grams: 125.0,
      },
      {
        id: 'chicken-casserole-4',
        food_id: '094ca69f-aae1-5955-aa27-c197a142d724',
        food_name: 'Cheddar cheese',
        grams: 84.0,
      },
    ],
  },
  {
    id: 'bfbaef60-b0c7-5f27-b241-6b855f6201ec',
    name: 'Apple Corn Chili',
    servings: 4,
    minutes: 39,
    steps: [
      {
        text: 'Heat 1 tbsp oil in a pot and brown the chicken pieces, then set them aside.',
        minutes: 6,
      },
      {
        text: 'Add the rest of the oil, the onion, green chiles and the garlic. Cook until soft.',
        minutes: 4,
      },
      {
        text: 'Stir in the corn and apple, cumin and a pinch of cayenne. Cook until the corn starts to brown.',
        minutes: 4,
      },
      {
        text: 'Add the black beans, the chicken, the broth and 2 cups of water. Simmer.',
        minutes: 15,
      },
      {
        text: 'Serve in bowls with a spoon of sour cream on top.',
        minutes: null,
      },
    ],
    staples: [
      '2 tablespoons olive oil',
      '2 cloves garlic',
      '1/2 tablespoon ground cumin',
      '1/8 teaspoon cayenne pepper',
      '2 teaspoons chicken bouillon',
      '2 cups water',
      '1/4 cup fresh, chopped cilantro',
    ],
    source_name: 'Produce For Better Health Foundation',
    source_url: 'https://www.myplate.gov/recipes/apple-corn-chili',
    per_serving: {
      kcal: 292.9,
      protein_g: 21.6,
      carb_g: 44.9,
      fat_g: 4.5,
    },
    ingredients: [
      {
        id: 'apple-corn-chili-0',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 226.8,
      },
      {
        id: 'apple-corn-chili-1',
        food_id: '3a8d620b-3460-5d91-9abb-78c4eface3b2',
        food_name: 'Onion, raw',
        grams: 110.0,
      },
      {
        id: 'apple-corn-chili-2',
        food_id: 'f5f5ae73-04c6-5094-9efb-1b5b5052b4c4',
        food_name:
          "Corn, sweet, yellow, frozen, kernels cut off cob, unprepared (Includes foods for USDA's Food Distribution Program)",
        grams: 238.0,
      },
      {
        id: 'apple-corn-chili-3',
        food_id: '639dcd84-3199-563d-8634-90544979f92c',
        food_name: 'Apple, with skin',
        grams: 364.0,
      },
      {
        id: 'apple-corn-chili-4',
        food_id: '15e6b12f-b9ba-5f98-9908-603c338e5b90',
        food_name: 'Black beans, cooked',
        grams: 255.1,
      },
      {
        id: 'apple-corn-chili-5',
        food_id: '59666677-6d62-50e1-977b-cb05fbc2673d',
        food_name: 'Peppers, chili, green, canned',
        grams: 127.6,
      },
      {
        id: 'apple-corn-chili-6',
        food_id: 'bdbc07a9-a753-5eca-b985-5e5af3a0b3f0',
        food_name: 'Cream, sour, reduced fat, cultured',
        grams: 60.5,
      },
    ],
  },
  {
    id: '82826481-1558-5954-9dba-43b79f21d6ff',
    name: 'Curried Chicken with Raisins and Mushrooms',
    servings: 4,
    minutes: 40,
    steps: [
      {
        text: 'Cook the chicken in olive oil, covered.',
        minutes: 5,
      },
      {
        text: 'Add the mushroom, bell pepper and cook until soft.',
        minutes: 4,
      },
      {
        text: 'Add the broth, raisins, rice and curry powder and bring to a boil.',
        minutes: 3,
      },
      {
        text: 'Cover and simmer until the rice is done, then fluff.',
        minutes: 18,
      },
    ],
    staples: [
      '1 1/2 teaspoons olive oil',
      '2 cups low sodium chicken broth',
      '1 1/2 tablespoons curry powder',
    ],
    source_name: 'Produce for Better Health Foundation',
    source_url: 'https://www.myplate.gov/recipes/curried-chicken-raisins-and-mushrooms',
    per_serving: {
      kcal: 357.8,
      protein_g: 28.9,
      carb_g: 54.7,
      fat_g: 3.5,
    },
    ingredients: [
      {
        id: 'curried-chicken-raisins-and-mushrooms-0',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 400.0,
      },
      {
        id: 'curried-chicken-raisins-and-mushrooms-1',
        food_id: '1c21df5b-741c-5d20-9d6e-1d3707d4b7ed',
        food_name: 'Mushrooms, white, raw',
        grams: 280.0,
      },
      {
        id: 'curried-chicken-raisins-and-mushrooms-2',
        food_id: '31cb9db7-ab80-5610-b3d5-15c2d58e3e6d',
        food_name: 'Peppers, sweet, red, raw',
        grams: 59.5,
      },
      {
        id: 'curried-chicken-raisins-and-mushrooms-3',
        food_id: '0a4307bc-3442-5872-b07f-e54a8ae6dcb9',
        food_name: "Raisins, dark, seedless (Includes foods for USDA's Food Distribution Program)",
        grams: 145.0,
      },
      {
        id: 'curried-chicken-raisins-and-mushrooms-4',
        food_id: '54875974-0b5d-5706-a3f0-53dc01ae86cd',
        food_name: 'White rice, cooked',
        grams: 316.0,
      },
    ],
  },
  {
    id: '477d4550-3b17-5002-a6f3-e3c1b56866af',
    name: 'Brown Rice with Sizzling Chicken and Vegetables',
    servings: 4,
    minutes: 24,
    steps: [
      {
        text: 'Mix the soy sauce, water, honey and cornstarch.',
        minutes: null,
      },
      {
        text: 'Cook the garlic in hot oil, then add the chicken and cook through.',
        minutes: 6,
      },
      {
        text: 'Add the onion, carrot, broccoli, bell pepper, corn and cook until just tender.',
        minutes: 6,
      },
      {
        text: 'Pour in the sauce and stir until it thickens.',
        minutes: 2,
      },
      {
        text: 'Serve over the brown rice.',
        minutes: null,
      },
    ],
    staples: [
      '3 tablespoons reduced-sodium soy sauce',
      '1/4 cup water',
      '1 tablespoon cornstarch',
      '1 1/2 tablespoons canola or corn oil',
      '2 cloves garlic',
    ],
    source_name:
      'Meeting Your MyPlate Goals on a Budget MyPlate National Strategic Partners Toolkit',
    source_url: 'https://www.myplate.gov/recipes/brown-rice-sizzling-chicken-and-vegetables',
    per_serving: {
      kcal: 390.7,
      protein_g: 31.5,
      carb_g: 54.9,
      fat_g: 4.8,
    },
    ingredients: [
      {
        id: 'brown-rice-sizzling-chicken-and-vegetables-0',
        food_id: '9ca78774-79aa-50fa-aa0a-eba2c1dd1afe',
        food_name: 'Brown rice, cooked',
        grams: 606.0,
      },
      {
        id: 'brown-rice-sizzling-chicken-and-vegetables-1',
        food_id: '9bd256da-5e33-51d0-8487-2e87068f5e80',
        food_name: 'Honey',
        grams: 21.0,
      },
      {
        id: 'brown-rice-sizzling-chicken-and-vegetables-2',
        food_id: '331ddc0e-ef64-5767-b133-33d840e11ab0',
        food_name: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
        grams: 453.6,
      },
      {
        id: 'brown-rice-sizzling-chicken-and-vegetables-3',
        food_id: '3a8d620b-3460-5d91-9abb-78c4eface3b2',
        food_name: 'Onion, raw',
        grams: 70.0,
      },
      {
        id: 'brown-rice-sizzling-chicken-and-vegetables-4',
        food_id: '27f4fe5b-fe78-5957-aebb-f82dc32a5085',
        food_name: 'Carrots, raw',
        grams: 183.0,
      },
      {
        id: 'brown-rice-sizzling-chicken-and-vegetables-5',
        food_id: 'b6663efd-e824-5830-b07b-1673c0908f57',
        food_name: 'Broccoli, raw',
        grams: 132.0,
      },
      {
        id: 'brown-rice-sizzling-chicken-and-vegetables-6',
        food_id: '31cb9db7-ab80-5610-b3d5-15c2d58e3e6d',
        food_name: 'Peppers, sweet, red, raw',
        grams: 119.0,
      },
    ],
  },
];
