"""Regenerates every mockup page in design/. Usage: python3 design/_generator/build.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import pages_b  # noqa: E402
import pages_other  # noqa: E402
import pages_login  # noqa: E402
import pages_version  # noqa: E402
import pages_photo  # noqa: E402
import pages_motion  # noqa: E402
import pages_consoles  # noqa: E402
import pages_rawg  # noqa: E402
import pages_settings  # noqa: E402
import pages_igdb  # noqa: E402
import pages_models  # noqa: E402

OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = {
    "index.html": pages_other.overview,
    "a-collection.html": pages_other.direction_a,
    "b-collection-grid.html": pages_b.collection_grid,
    "b-collection-list.html": pages_b.collection_list,
    "game-detail.html": pages_b.game_detail,
    "add-game.html": pages_b.add_game,
    "edit-game.html": pages_b.edit_game,
    "filters-search.html": pages_b.filters_search,
    "wishlist.html": pages_b.wishlist,
    "statistics.html": pages_other.statistics,
    "empty-states.html": pages_other.empty_states,
    "mobile.html": pages_other.mobile,
    "login.html": pages_login.login,
    "version.html": pages_version.version,
    "photo-import.html": pages_photo.photo_import,
    "motion.html": pages_motion.motion,
    "consoles.html": pages_consoles.consoles,
    "console-detail.html": pages_consoles.console_detail,
    "console-edit.html": pages_consoles.console_edit,
    "consoles-phone.html": pages_consoles.consoles_phone,
    "rawg-link.html": pages_rawg.rawg_link,
    "add-menu.html": pages_settings.add_menu,
    "settings.html": pages_settings.settings,
    "igdb-settings.html": pages_igdb.igdb_settings,
    "igdb-cover.html": pages_igdb.igdb_cover,
    "igdb-logos.html": pages_igdb.igdb_logos,
    "igdb-batch.html": pages_igdb.igdb_batch,
    "console-models.html": pages_models.console_models,
}
for name, fn in PAGES.items():
    with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\r\n") as f:
        f.write(fn())
    print("wrote", name)
