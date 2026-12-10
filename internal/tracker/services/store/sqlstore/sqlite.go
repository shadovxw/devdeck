// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See third_party/focalboard/LICENSE.txt for license information.
// Changed for devdeck: use the pure-Go modernc SQLite driver (no CGO),
// registered under the "sqlite3" name the store code expects.

package sqlstore

import (
	"database/sql"

	sqlite "modernc.org/sqlite"
)

func init() {
	sql.Register("sqlite3", &sqlite.Driver{})
}
