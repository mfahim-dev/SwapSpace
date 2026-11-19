-- Exchange emails (docs/notifications.md): each student can switch them off on their profile.
-- On by default, so students hear about new requests without having to find the setting.
ALTER TABLE "profiles" ADD COLUMN "email_notifications" BOOLEAN NOT NULL DEFAULT true;
