/*
# Seed deterministic prospecting scoring rules

1. Data changes
- Add the default explainable scoring catalog for every existing organization.
- New organizations can use the same catalog through `seed_default_scoring_rules`.

2. Security
- Rows remain protected by the existing organization-scoped scoring_rules policies.

3. Important notes
- Existing custom rules are preserved because inserts use the organization/key uniqueness constraint.
*/

INSERT INTO scoring_rules (organization_id, name, key, description, category, condition_config, points, position)
SELECT o.id, r.name, r.key, r.description, r.category, r.condition_config, r.points, r.position
FROM organizations o
CROSS JOIN (VALUES
  ('No website', 'no_website', 'The prospect has no website', 'website', '{"field":"website_status","value":"none"}'::jsonb, 35, 10),
  ('Website unreachable', 'website_unreachable', 'The listed website cannot be reached', 'website', '{"field":"website_status","value":"unreachable"}'::jsonb, 25, 20),
  ('Poor performance', 'poor_performance', 'Website performance is below 40', 'website', '{"field":"performance_score","lt":40}'::jsonb, 20, 30),
  ('Fair performance', 'fair_performance', 'Website performance is between 40 and 59', 'website', '{"field":"performance_score","gte":40,"lt":60}'::jsonb, 12, 40),
  ('No HTTPS', 'no_https', 'Website does not use HTTPS', 'website', '{"field":"https_enabled","value":false}'::jsonb, 10, 50),
  ('Not responsive', 'not_responsive', 'Website is not responsive', 'website', '{"field":"responsive","value":false}'::jsonb, 20, 60),
  ('No contact form', 'no_contact_form', 'No contact form was detected', 'contact', '{"field":"has_contact_form","value":false}'::jsonb, 10, 70),
  ('No booking system', 'no_booking', 'No booking system was detected', 'conversion', '{"field":"has_booking","value":false}'::jsonb, 10, 80),
  ('No e-commerce', 'no_ecommerce', 'No e-commerce capability was detected', 'conversion', '{"field":"has_ecommerce","value":false}'::jsonb, 5, 90),
  ('No clear CTA', 'no_clear_cta', 'No clear call to action was detected', 'conversion', '{"field":"has_clear_cta","value":false}'::jsonb, 10, 100),
  ('Strong rating', 'strong_rating', 'Rating is at least 4.3', 'business', '{"field":"rating","gte":4.3}'::jsonb, 8, 110),
  ('High review volume', 'high_reviews', 'Review volume is at least 100', 'visibility', '{"field":"reviews_count","gte":100,"lt":500}'::jsonb, 8, 120),
  ('Very high review volume', 'very_high_reviews', 'Review volume is at least 500', 'visibility', '{"field":"reviews_count","gte":500}'::jsonb, 12, 130),
  ('Target industry', 'target_industry', 'Prospect matches the search industry', 'business', '{"field":"industry","matches_search":true}'::jsonb, 10, 140)
) AS r(name, key, description, category, condition_config, points, position) ON CONFLICT (organization_id, key) DO NOTHING;
