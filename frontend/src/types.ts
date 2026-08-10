export interface UserProfile {
  id: number
  email: string
  nickname: string | null
  avatar_url: string | null
  status: number
  locale: string | null
  timezone: string | null
}

export interface City {
  id: number
  code: string
  name: string
  country_code: string
  country_name: string
  lat: number
  lng: number
}

export interface Stopover {
  city_code: string
  priority: number
  selected_airports?: string[]
}

export interface Fare {
  id: number
  type: string
  origin: string
  destination: string
  price: number
  currency: string
  segments: any[]
  plan_id?: number
}

export interface Plan {
  id: number
  user_id: number
  name: string
  origin_city: string
  return_city: string
  depart_date: string
  return_date: string
  stopovers: Stopover[]
  status: string
  created_at: string
  updated_at: string
  fares?: Fare[]
}

export interface Flight {
  flight_no: string
  airline_code: string
  airline_name: string
  airline_name_zh: string
  airline_logo: string
  dep_airport: string
  arr_airport: string
  dep_airport_name_zh: string
  arr_airport_name_zh: string
  dep_time: string
  arr_time: string
  flight_duration: number
  arrival_plus_days: number
  city_from: string
  city_to: string
  direction: string
  from_airport: string
  to_airport: string
}

export interface Candidate {
  cities: string[]
  anchor: { id: number; price: number; segments: any[] } | null
  legs: { id: number; price: number; segments: any[] }[]
  cost: number
  comfort: number
  desireScore: number
  scores: { cost: number; comfort: number; desire: number }
  totalScore: number
  breakdown: {
    airfare: number
    lodging: number
    daily: number
    transport: number
    visa: number
    tripDays: number
  }
  visitedCities: { code: string; desire: number }[]
}

export interface AirportResult {
  iata_code: string
  name: string
  name_zh: string
  municipality: string
  iso_country: string
  type: string
  latitude_deg: number
  longitude_deg: number
  country_name: string
  country_name_zh: string
  flag_code: string
}
