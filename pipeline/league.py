"""Conference and division membership, keyed by ESPN team id."""
DIVISIONS = {
    "Atlantic": ("East", [2, 17, 18, 20, 28]), "Central": ("East", [4, 5, 8, 11, 15]),
    "Southeast": ("East", [1, 30, 14, 19, 27]), "Northwest": ("West", [7, 16, 25, 22, 26]),
    "Pacific": ("West", [9, 12, 13, 21, 23]), "Southwest": ("West", [6, 10, 29, 3, 24]),
}
TEAM_DIV = {t: (conf, div) for div, (conf, ts) in DIVISIONS.items() for t in ts}
