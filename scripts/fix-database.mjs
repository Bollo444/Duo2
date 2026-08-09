// Script to fix database issues
// Run with: node scripts/fix-database.mjs

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://hmhpusxuuutrgpaopqqz.supabase.co';
const SUPABASE_SERVICE_KEY = 'REMOVED-SECRET';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function main() {
  console.log('🔍 Checking auth users...\n');
  
  // Check auth users
  const { data: authData, error: authError } = await supabase.auth.admin.listUsers();
  
  if (authError) {
    console.error('❌ Error fetching auth users:', authError.message);
    return;
  }
  
  console.log(`👥 Found ${authData.users.length} auth users:`);
  authData.users.forEach(u => {
    console.log(`  - ${u.email} (${u.id})`);
  });
  
  // Get current profiles
  console.log('\n🔍 Fetching profiles...\n');
  let { data: profiles, error: fetchError } = await supabase
    .from('profiles')
    .select('user_id, username, email, couple_code, is_paired');
  
  if (fetchError) {
    console.error('❌ Error fetching profiles:', fetchError.message);
    return;
  }
  
  console.log(`📋 Found ${profiles.length} profiles`);
  if (profiles.length > 0) {
    console.table(profiles);
  }
  
  // Create missing profiles for auth users
  const existingUserIds = new Set(profiles.map(p => p.user_id));
  const missingUsers = authData.users.filter(u => !existingUserIds.has(u.id));
  
  if (missingUsers.length > 0) {
    console.log(`\n⚠️ Found ${missingUsers.length} auth users WITHOUT profiles. Creating...`);
    
    for (const user of missingUsers) {
      const coupleCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const username = user.email?.split('@')[0] || `user_${user.id.substring(0, 8)}`;
      
      const { error: insertError } = await supabase
        .from('profiles')
        .insert({
          user_id: user.id,
          username: username,
          email: user.email,
          couple_code: coupleCode,
          is_paired: false,
          display_name: username,
        });
      
      if (insertError) {
        console.error(`❌ Failed to create profile for ${user.email}:`, insertError.message);
      } else {
        console.log(`✅ Created profile for ${user.email} with code ${coupleCode}`);
      }
    }
  } else {
    console.log('\n✅ All auth users have profiles!');
  }
  
  // Refresh profiles list
  const { data: finalProfiles } = await supabase
    .from('profiles')
    .select('user_id, username, email, couple_code, is_paired');
  
  // Generate codes for any without
  const needsCode = finalProfiles?.filter(p => !p.couple_code) || [];
  if (needsCode.length > 0) {
    console.log(`\n⚠️ Found ${needsCode.length} profiles without couple codes. Generating...`);
    
    for (const profile of needsCode) {
      const newCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      
      await supabase
        .from('profiles')
        .update({ couple_code: newCode })
        .eq('user_id', profile.user_id);
      
      console.log(`✅ Generated code ${newCode} for ${profile.email}`);
    }
  }
  
  // Show final state
  console.log('\n📋 Final profiles:');
  const { data: showProfiles } = await supabase
    .from('profiles')
    .select('username, email, couple_code, is_paired');
  console.table(showProfiles);
  
  console.log('\n✨ Database fix complete!');
  console.log('\n📝 You can now pair users using these couple codes!');
}

main().catch(console.error);
