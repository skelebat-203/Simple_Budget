// The built-in category and account names are stored in English (the app's logic, imports and Sync match on
// them). Only what is shown is translated; a name the user typed is shown as typed.
import { t, type StringKey } from '.'

const BUILT_IN: Record<string, StringKey> = {
  'Income': 'name_income', 'Pay': 'name_pay', 'Incidental Income': 'name_incidental_income', 'Taxes': 'name_taxes',
  'Net Income': 'name_net_income', 'Savings': 'name_savings', 'Expenses': 'name_expenses', 'Left Over': 'name_left_over',
  'Groceries': 'name_groceries', 'Gas': 'name_gas', 'Gifts': 'name_gifts', 'Charity': 'name_charity',
  'Miscellaneous': 'name_miscellaneous', 'United Way': 'name_united_way', 'Wikipedia': 'name_wikipedia', 'Library': 'name_library',
  'Incidentals': 'name_incidentals', 'Coffee Shops': 'name_coffee_shops', 'Treats': 'name_treats', 'Snacks': 'name_snacks',
  'Pet Stuff': 'name_pet_stuff', 'Eat Food Out': 'name_eat_food_out', 'Dates': 'name_dates', 'Family Time': 'name_family_time',
  'Clothing': 'name_clothing', 'Shoes': 'name_shoes', 'General Self Care': 'name_general_self_care', 'Books': 'name_books',
  'Alcohol': 'name_alcohol', 'Hair Cuts': 'name_hair_cuts', 'Decorations': 'name_decorations', 'Crafting': 'name_crafting',
  'Medical': 'name_medical', 'Insurance': 'name_insurance', 'Car': 'name_car', 'Life': 'name_life', 'Dental': 'name_dental',
  'Vision': 'name_vision', 'Maintenance': 'name_maintenance', 'House': 'name_house', 'Lawn Mowing': 'name_lawn_mowing',
  'Debt': 'name_debt', 'Mortgage': 'name_mortgage', 'Credit Card': 'name_credit_card', 'Utilities': 'name_utilities',
  'Power': 'name_power', 'Water': 'name_water', 'Internet': 'name_internet', 'Phone': 'name_phone', 'Trash': 'name_trash',
  'Subscriptions': 'name_subscriptions', 'Gym': 'name_gym', 'General Maintenance': 'name_general_maintenance',
  'Roth 401k': 'name_roth_401k', 'Traditional 401k': 'name_traditional_401k', 'Roth IRA': 'name_roth_ira', 'IRA': 'name_ira', '403b': 'name_403b', 'HSA': 'name_hsa', 'FSA': 'name_fsa',
  'Misc': 'name_misc', 'Emergency': 'name_emergency', 'Brokerage': 'name_brokerage',
}

export const nameLabel = (name: string) => (Object.hasOwn(BUILT_IN, name) ? t(BUILT_IN[name]) : name)
