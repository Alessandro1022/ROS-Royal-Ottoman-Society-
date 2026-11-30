"""Skriver in ROS säkerhetsinställningar i Synapse genererade homeserver.yaml.

Körs inne i Synapse-containern (där PyYAML finns) av scripts/setup.sh.
"""
import os
import yaml

PATH = "/data/homeserver.yaml"
domain = os.environ["MATRIX_DOMAIN"]
pg_password = os.environ["POSTGRES_PASSWORD"]

with open(PATH) as f:
    cfg = yaml.safe_load(f)

cfg.update({
    "public_baseurl": f"https://{domain}/",
    "listeners": [{
        "port": 8008,
        "tls": False,
        "type": "http",
        "x_forwarded": True,
        "bind_addresses": ["0.0.0.0"],
        "resources": [{"names": ["client"], "compress": False}],
    }],
    "database": {
        "name": "psycopg2",
        "args": {
            "user": "synapse",
            "password": pg_password,
            "database": "synapse",
            "host": "postgres",
            "cp_min": 5,
            "cp_max": 10,
        },
    },
    # Sluten förening: ingen federation med andra Matrix-servrar
    "federation_domain_whitelist": [],
    "allow_public_rooms_over_federation": False,
    "allow_public_rooms_without_auth": False,
    # Registrering bara med inbjudningskod från admin
    "enable_registration": True,
    "registration_requires_token": True,
    # Kryptering på i alla nya rum
    "encryption_enabled_by_default_for_room_type": "all",
    # Minimera metadata
    "presence": {"enabled": False},
    "url_preview_enabled": False,
    "user_ips_max_age": "1d",
    "redaction_retention_period": "1d",
    "user_directory": {"enabled": True, "search_all_users": True},
    "limit_profile_requests_to_users_who_share_rooms": True,
    "require_auth_for_profile_requests": True,
    "report_stats": False,
    "enable_metrics": False,
    "max_upload_size": "50M",
})

with open(PATH, "w") as f:
    yaml.safe_dump(cfg, f, sort_keys=False, allow_unicode=True)

print("homeserver.yaml uppdaterad")
