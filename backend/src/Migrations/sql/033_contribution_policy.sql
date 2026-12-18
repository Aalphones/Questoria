ALTER TABLE worlds MODIFY contribution_policy LONGTEXT NULL;

UPDATE worlds SET contribution_policy = '{"enabled":false,"allowed_kinds":[]}';

ALTER TABLE worlds ADD CONSTRAINT worlds_contribution_policy_json CHECK (JSON_VALID(contribution_policy));
