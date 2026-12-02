"""Print the API's OpenAPI spec (no server needed). `make api-client` turns it into TS types."""

import json

from app.main import app

if __name__ == "__main__":
    print(json.dumps(app.openapi(), indent=2))
