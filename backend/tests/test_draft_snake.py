from app.routers.draft import _team_on_the_clock


def test_snake_order():
    order = [10, 20, 30, 40]  # team ids by draft position
    # Round 1 forward
    assert _team_on_the_clock(order, 1) == 10
    assert _team_on_the_clock(order, 4) == 40
    # Round 2 reversed
    assert _team_on_the_clock(order, 5) == 40
    assert _team_on_the_clock(order, 8) == 10
    # Round 3 forward again
    assert _team_on_the_clock(order, 9) == 10
    assert _team_on_the_clock(order, 12) == 40


def test_empty_order():
    assert _team_on_the_clock([], 1) is None
