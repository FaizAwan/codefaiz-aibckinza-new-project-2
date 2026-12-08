-- Seed data: default plan and a super admin.
-- Super admin login: admin@hms.local / Admin@12345  (CHANGE THIS after first login)
-- The password hash below is generated with password_hash('Admin@12345', PASSWORD_BCRYPT).
INSERT INTO plans (name, price_pkr, duration_days, is_active)
VALUES ('Standard Monthly', 6000, 30, 1);

INSERT INTO super_admins (name, email, password_hash)
VALUES ('Platform Owner', 'admin@hms.local',
        '$2y$10$7Yb0c6pGf0Vt1Hn9q8r0Ye4cJ5sVb0m3H7Tn9kQzX1p2L3oR4sS5u');