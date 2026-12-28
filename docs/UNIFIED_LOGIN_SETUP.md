# Unified login setup

Use the existing Store FMS Supabase project. The migration creates a separate unified schema for merged accounts and permissions.

1. Open **SQL Editor** in the Store project.
2. Paste and run [001_unified_login.sql](../backend/database/unified/001_unified_login.sql) once. If the unified schema already exists, stop and check which migration was applied. The earlier foundation SQL is a separate draft.
3. In Table Editor, check that unified.members and unified.grants exist.
4. In **Authentication > Users**, create the intended administrator as an email/password user or select the correct existing Auth user. Copy that user's UID.
5. In SQL Editor, replace the placeholder UUID below with the Auth user UID. Change the username and display name if needed, then run the insert.

    insert into unified.members (id, username, name, active, administrator)
    values ('00000000-0000-0000-0000-000000000000', 'unified-admin', 'Unified Administrator', true, true);

The app still uses temporary login. Restart npm run dev and use the existing Orders credentials. To use Store credentials, set DEV_LOGIN_SOURCE=store in the merged .env and restart. The existing development admin can preview all systems.

The new admin credentials will work once the permanent backend is connected.

[Supabase Auth user management](https://supabase.com/docs/guides/auth/managing-user-data)
