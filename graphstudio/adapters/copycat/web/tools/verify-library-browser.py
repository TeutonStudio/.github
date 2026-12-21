import argparse
import re

from playwright.sync_api import expect, sync_playwright

from icon_select import choose, option_labels


parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4320/')
args = parser.parse_args()


def delay_library_preview(route):
    response = route.fetch()
    hook = '''
const preview = self.onmessage;
self.onmessage = event => {
    const {id, entry} = event.data;
    if (entry.version === 1) {
        self.postMessage({id, error: 'Testfehler'});
    } else {
        setTimeout(() => preview(event), entry.version ? 500 : 8000);
    }
};
'''
    route.fulfill(response=response, body=f'{response.text()}\n{hook}')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium-browser',
        args=['--no-sandbox', '--enable-unsafe-swiftshader'],
    )
    context = browser.new_context(viewport={'width': 1440, 'height': 1000})
    context.route(re.compile(r'/library-preview\.worker(?:-[^/?]+)?\.js(?:\?.*)?$'), delay_library_preview)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(args.url)

    header = page.locator('.graph-heading')
    library = page.get_by_role('dialog', name='Bibliothek', exact=True)
    rows = library.locator('.file-list')
    version = library.get_by_role('combobox', name='Bibliotheksversion')
    spinner = library.locator('.file-preview-spinner')

    def rename(name):
        header.get_by_role('button', name='Graphnamen ändern').click()
        field = header.get_by_role('textbox', name='Graphname', exact=True)
        field.fill(name)
        field.press('Enter')

    def open_library():
        header.get_by_role('button', name='Bibliothek', exact=True).click()

    def close_library():
        library.locator('footer').get_by_role('button', name='Schließen', exact=True).click()

    def delete_dialog(name):
        library.get_by_role('button', name='Löschen …', exact=True).click()
        return page.get_by_role('dialog', name=f'Löschen · {name}', exact=True)

    name = 'Bibliotheksprüfung'
    rename(name)
    for number in (1, 2):
        header.get_by_role('button', name=f'Als v{number} speichern', exact=True).click()

    open_library()
    rows.get_by_role('button', name=re.compile(name)).click()
    expect(spinner).to_be_visible()
    library.get_by_role('searchbox').fill('Bibliotheks')
    choose(version, label=re.compile(r'^v2\b'))
    expect(library.locator('.file-preview canvas')).to_be_visible()
    expect(spinner).to_have_count(0)
    choose(version, label=re.compile(r'^v1\b'))
    expect(library.get_by_role('alert')).to_contain_text('Testfehler')
    expect(spinner).to_have_count(0)
    expect(library.get_by_role('button', name='Als Karte öffnen')).to_be_enabled()
    choose(version, label='Unversioniert')
    expect(spinner).to_be_visible()
    library.get_by_role('button', name='Als Karte öffnen').click()
    expect(library).to_have_count(0)

    open_library()
    rows.get_by_role('button', name=re.compile(name)).click()
    choose(version, label=re.compile(r'^v2\b'))
    dialog = delete_dialog(name)
    dialog.get_by_role('button', name='Gewählte Version löschen').click()
    rows.get_by_role('button', name=re.compile(name)).click()
    labels = option_labels(version)
    assert labels[0] == 'Unversioniert' and len(labels) == 2 and labels[1].startswith('v1')
    dialog = delete_dialog(name)
    dialog.get_by_role('radio', name=re.compile(r'Gesamten Eintrag löschen.*Unversioniert')).check()
    dialog.get_by_role('button', name='Gesamten Eintrag löschen', exact=True).click()
    expect(rows.get_by_role('button', name=re.compile(name))).to_have_count(0)
    close_library()
    expect(header.locator('.graph-name')).not_to_have_text(name)

    draft = 'Nur Arbeitsstand'
    rename(draft)
    open_library()
    rows.get_by_role('button', name=re.compile(draft)).click()
    dialog = delete_dialog(draft)
    dialog.get_by_role('button', name='Gesamten Eintrag löschen', exact=True).click()
    expect(rows.get_by_role('button', name=re.compile(draft))).to_have_count(0)
    close_library()
    expect(header.locator('.graph-name')).not_to_have_text(draft)

    saved = 'Geöffnete feste Version'
    rename(saved)
    for number in (1, 2):
        header.get_by_role('button', name=f'Als v{number} speichern', exact=True).click()
    choose(header.get_by_role('combobox', name='Graphversion'), label='v2')
    page.get_by_role('button', name='Meine Bibliotheken', exact=True).click()
    my_library = page.get_by_role('dialog', name='Meine Bibliotheken')
    my_library.get_by_role('button', name='Gespeicherte Inhalte').click()
    my_library.locator('.saved-entry').filter(has_text=saved).get_by_role('button', name='Versionen löschen …').click()
    dialog = page.get_by_role('dialog', name=f'Löschen · {saved}', exact=True)
    dialog.get_by_role('radio', name=re.compile(r'Gesamten Eintrag löschen.*2 Versionen.*Unversioniert')).check()
    dialog.get_by_role('button', name='Gesamten Eintrag löschen', exact=True).click()
    expect(my_library.locator('.saved-entry').filter(has_text=saved)).to_have_count(0)
    my_library.get_by_role('button', name='Schließen', exact=True).click()
    expect(header.locator('.graph-name')).not_to_have_text(saved)
    expect(page.locator('.workspace-status')).to_have_text('Im Browser gespeichert')

    page.reload()
    open_library()
    expect(rows.get_by_role('button')).to_have_count(0)
    assert not errors, errors
    browser.close()
