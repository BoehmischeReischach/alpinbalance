import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://anjqmbrzosxdcuevoebh.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFuanFtYnJ6b3N4ZGN1ZXZvZWJoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjMzOTU0MzQsImV4cCI6MjA3ODk3MTQzNH0.MkY0rI1jVeYrANtAHXPjHCtEVq5odqXCw-Sq5itPqus";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
