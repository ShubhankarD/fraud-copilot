import json


def test_upload_assign_and_my_cases(client, db_session):
    # Create a user via register (ENABLE_SIGNUP may be False in env; create directly via DB if necessary)
    # For simplicity, create user via DB session
    from server.auth.models import AuthUser as User
    from server.auth.models import Role
    db = db_session
    # create or get admin role
    admin_role = db.query(Role).filter(Role.name == 'admin').first()
    if not admin_role:
        admin_role = Role(name='admin', description='admin role')
        db.add(admin_role)
        db.commit()
        db.refresh(admin_role)

    # create or get user
    user = db.query(User).filter(User.email == 'admin@example.com').first()
    if not user:
        user = User(email='admin@example.com', password_hash='$argon2$fakehash')
        db.add(user)
        db.commit()
        db.refresh(user)

    # ensure role assigned
    if all(r.name != 'admin' for r in user.roles):
        user.roles.append(admin_role)
        db.commit()

    # create a session manually and make access token cookie by calling login endpoint
    # We'll bypass login and create a session row
    from server.auth.models import AuthSession as Sess
    from server.auth.security import new_token, sha256, make_access_token
    from datetime import datetime, timedelta, timezone
    from server.config import ACCESS_EXPIRES

    refresh = new_token(48)
    sess = Sess(user_id=user.id, refresh_token_hash=sha256(refresh), user_agent='tests', ip='127.0.0.1', expires_at=datetime.now(timezone.utc) + timedelta(days=30))
    db.add(sess)
    db.commit()
    db.refresh(sess)

    access = make_access_token(user.id, sess.id)

    # Set cookies on the test client
    client.cookies.set('access_token', access)
    client.cookies.set('refresh_token', refresh)

    # Upload CSV (use existing sample)
    with open('server/data/mock_cases.csv', 'rb') as f:
        resp = client.post('/upload-cases', files={'file': ('mock_cases.csv', f, 'text/csv')})
        assert resp.status_code == 200

    # Pick a case id from CSV and assign it to our user via admin endpoint
    case_id = 'C01000'
    resp = client.post(f'/admin/cases/{case_id}/assign', json={'user_id': user.id})
    if resp.status_code != 200:
        print('ASSIGN RESP STATUS', resp.status_code)
        try:
            print('ASSIGN RESP JSON', resp.json())
        except Exception:
            print('ASSIGN RESP TEXT', resp.text)
    assert resp.status_code == 200

    # Now request /cases/my and ensure the assigned case is present
    resp = client.get('/cases/my')
    assert resp.status_code == 200
    data = resp.json()
    assert any(c['case_id'] == case_id for c in data)
