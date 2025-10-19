-- Setup Multi-Tenant Configuration
-- Execute this in your Supabase SQL editor

-- 1. Create DXC client
INSERT INTO clients (id, name, slug, description, settings, is_active, created_at) 
VALUES (
  'dxc-v01', 
  'DXC Technology v01', 
  'dxc-v01', 
  'DXC AI Assistant Platform',
  '{
    "theme": "dxc",
    "primary_color": "#5F249F",
    "secondary_color": "#000000",
    "logo": "/images/dxc-logo.svg",
    "login_logo": "/images/dxc-logo-login.svg",
    "company_name": "DXC AI Assistant"
  }'::jsonb,
  true,
  now()
);

-- 2. Create DPAC client
INSERT INTO clients (id, name, slug, description, settings, is_active, created_at) 
VALUES (
  'dpac-v01', 
  'DPaC v01', 
  'dpac-v01', 
  'DPaC AI Assistant Platform',
  '{
    "theme": "dpac",
    "primary_color": "#0066CC",
    "secondary_color": "#003366",
    "logo": "/images/dpac-logo.svg",
    "login_logo": "/images/dpac-logo-login.svg",
    "company_name": "DPaC AI Assistant"
  }'::jsonb,
  true,
  now()
);

-- 3. Create test client with custom colors
INSERT INTO clients (id, name, slug, description, settings, is_active, created_at) 
VALUES (
  'testclient-v01', 
  'Test Client v01', 
  'testclient-v01', 
  'Test Client for Multi-Tenant',
  '{
    "theme": "dxc",
    "primary_color": "#FF6B35",
    "secondary_color": "#2C3E50",
    "logo": "/images/dxc-logo.svg",
    "login_logo": "/images/dxc-logo-login.svg",
    "company_name": "Test AI Assistant"
  }'::jsonb,
  true,
  now()
);

-- 4. Assign users to clients (update existing users)
UPDATE users 
SET client_id = 'dxc-v01', updated_at = now()
WHERE email LIKE '%@dxc.com' AND client_id IS NULL;

UPDATE users 
SET client_id = 'dpac-v01', updated_at = now()
WHERE email LIKE '%@dpac.com' AND client_id IS NULL;

-- 5. Create projects for each client
INSERT INTO projects (id, client_id, name, slug, description, owner_id, created_by, is_active, created_at)
SELECT 
  'dxc-v01-project-' || generate_series(1, 3),
  'dxc-v01',
  'DXC Project ' || generate_series(1, 3),
  'dxc-v01-project-' || generate_series(1, 3),
  'DXC Project ' || generate_series(1, 3) || ' Description',
  u.id,
  u.id,
  true,
  now()
FROM users u 
WHERE u.client_id = 'dxc-v01' 
LIMIT 1;

INSERT INTO projects (id, client_id, name, slug, description, owner_id, created_by, is_active, created_at)
SELECT 
  'dpac-v01-project-' || generate_series(1, 3),
  'dpac-v01',
  'DPaC Project ' || generate_series(1, 3),
  'dpac-v01-project-' || generate_series(1, 3),
  'DPaC Project ' || generate_series(1, 3) || ' Description',
  u.id,
  u.id,
  true,
  now()
FROM users u 
WHERE u.client_id = 'dpac-v01' 
LIMIT 1;

-- 6. Verify setup
SELECT 
  c.id,
  c.name,
  c.settings->>'theme' as theme,
  c.settings->>'primary_color' as primary_color,
  c.settings->>'company_name' as company_name,
  COUNT(DISTINCT u.id) as user_count,
  COUNT(DISTINCT p.id) as project_count
FROM clients c
LEFT JOIN users u ON u.client_id = c.id
LEFT JOIN projects p ON p.client_id = c.id
GROUP BY c.id, c.name, c.settings
ORDER BY c.created_at;