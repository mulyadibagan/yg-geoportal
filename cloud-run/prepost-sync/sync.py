"""Run as the spreadsheet's Viewer service account on Cloud Run Jobs."""
import json
import os
import urllib.parse
import urllib.request


def request_json(url, headers, payload=None):
    body = None if payload is None else json.dumps(payload).encode()
    request = urllib.request.Request(url, data=body, headers=headers)
    with urllib.request.urlopen(request, timeout=25) as response:
        return json.load(response)


def response_metadata(row):
    metadata = list(row)
    modern = len(metadata) >= 13
    answer_column = 9 if modern else 6
    if len(metadata) > answer_column:
        metadata[answer_column] = '' if modern else '[]'
    return metadata


def main():
    metadata = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/'
    google_headers = {'Metadata-Flavor': 'Google'}
    scope = 'https://www.googleapis.com/auth/spreadsheets.readonly'
    access_token = request_json(metadata + 'token?' + urllib.parse.urlencode({'scopes': scope}), google_headers)['access_token']
    target = 'https://webgis-api.yayasangambut.org/api/prepost/sync'
    identity_url = metadata + 'identity?' + urllib.parse.urlencode({'audience': target, 'format': 'full'})
    with urllib.request.urlopen(urllib.request.Request(identity_url, headers=google_headers), timeout=15) as response:
        identity_token = response.read().decode().strip()
    sheet = urllib.parse.quote(os.environ['PREPOST_SHEETS_ID'], safe='')
    ranges = ['TEST_SESSIONS!A2:B', 'TEST_QUESTIONS!A2:I', 'TEST_RESPONSES!A2:M']
    query = urllib.parse.urlencode({'ranges': ranges}, doseq=True)
    result = request_json(f'https://sheets.googleapis.com/v4/spreadsheets/{sheet}/values:batchGet?{query}',
                          {'Authorization': 'Bearer ' + access_token})
    sessions, questions, responses = [item.get('values', []) for item in result['valueRanges']]
    selected = os.environ.get('PREPOST_SESSION_ID')
    count = 0
    for session in sessions:
        if not session or not str(session[0]).startswith('SESS-') or selected and session[0] != selected:
            continue
        session_id = session[0]
        request_json(target, {'Authorization': 'Bearer ' + identity_token, 'Content-Type': 'application/json'}, {
            'sessionId': session_id, 'sessions': [session],
            'questions': [row for row in questions if len(row) > 1 and row[1] == session_id],
            'responses': [response_metadata(row) for row in responses if len(row) > 1 and row[1] == session_id]
        })
        count += 1
    if selected and count == 0:
        raise RuntimeError('Requested session is missing.')
    print(f'Synchronized {count} session summaries.')


if __name__ == '__main__':
    main()
