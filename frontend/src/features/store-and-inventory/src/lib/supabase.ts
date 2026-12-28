import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = (window as Window & {workspaceStorageOrigin?: string}).workspaceStorageOrigin || location.origin;
const SUPABASE_KEY = 'preview';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
export const supabaseEnabled = !!SUPABASE_URL && !!SUPABASE_KEY;
