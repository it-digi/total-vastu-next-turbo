// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LocationField } from '../editor/LocationField';

type Save = (input: string) => Promise<string | null>;

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const input = () => screen.getByRole('textbox', { name: 'Property location' });
const save = () => screen.getByRole('button', { name: 'Save location' });
const open = async (name: RegExp | string = /Add location|Edit location/) => userEvent.click(screen.getByRole('button', { name }));

describe('LocationField: read-only', () => {
  it('without coordinates and without onSave it renders nothing at all', () => {
    const { container } = render(<LocationField />);
    expect(container).toBeEmptyDOMElement();
  });
  it('with coordinates and no onSave it shows them but offers no edit button', () => {
    render(<LocationField lat={26.9124} lng={75.7873} />);
    expect(screen.getByText('Lat 26.912400, Long 75.787300')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it.each([
    ['plain', 26.9124, 75.7873, 'Lat 26.912400, Long 75.787300'],
    ['zero/zero is a real place, not "missing"', 0, 0, 'Lat 0.000000, Long 0.000000'],
    ['negative hemisphere', -33.8688, 151.2093, 'Lat -33.868800, Long 151.209300'],
    ['extreme poles/antimeridian', 90, -180, 'Lat 90.000000, Long -180.000000'],
    ['more than six decimals is rounded for display', 12.3456789, 98.7654321, 'Lat 12.345679, Long 98.765432'],
    ['tiny values do not turn into exponent notation', 0.0000001, -0.0000001, 'Lat 0.000000, Long -0.000000'],
    ['integers are padded', 5, 6, 'Lat 5.000000, Long 6.000000'],
  ])('stored location: %s', (_name, lat, lng, text) => {
    render(<LocationField lat={lat} lng={lng} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByTitle('Stored property location')).toHaveTextContent(text);
  });
  it.each([
    ['both null', null, null],
    ['both undefined', undefined, undefined],
    ['only lat', 10, null],
    ['only lng', null, 10],
    ['lat set, lng undefined', 10, undefined],
  ])('half-known or missing coordinates (%s) are never shown as a location', (_n, lat, lng) => {
    render(<LocationField lat={lat} lng={lng} />);
    expect(screen.queryByText(/Lat /)).toBeNull();
    expect(screen.queryByTitle('Stored property location')).toBeNull();
  });
});

describe('LocationField: wording and entry point', () => {
  it('missing coordinates offer "Add location"', () => {
    render(<LocationField onSave={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Add location' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit location' })).toBeNull();
  });
  it('existing coordinates offer "Edit location" and never "Add location"', () => {
    render(<LocationField lat={1} lng={2} onSave={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Edit location' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add location' })).toBeNull();
  });
  it('a half-known location still says "Add location" (it is not usable)', () => {
    render(<LocationField lat={1} lng={null} onSave={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Add location' })).toBeInTheDocument();
  });
  it('opening an empty field focuses the input with the helpful placeholder', async () => {
    render(<LocationField onSave={vi.fn()} />);
    await open();
    expect(input()).toHaveFocus();
    expect(input()).toHaveAttribute('placeholder', 'Lat, Long or Google Maps link');
    expect(input()).toHaveValue('');
  });
  it.each([
    [26.9124, 75.7873, '26.9124, 75.7873'],
    [0, 0, '0, 0'],
    [-1.5, -2.25, '-1.5, -2.25'],
  ])('editing prefills the stored value (%s, %s) so it can be tweaked', async (lat, lng, expected) => {
    render(<LocationField lat={lat} lng={lng} onSave={vi.fn()} />);
    await open('Edit location');
    expect(input()).toHaveValue(expected);
  });
  it('the stored coordinates are replaced by the form while editing', async () => {
    render(<LocationField lat={1} lng={2} onSave={vi.fn()} />);
    await open('Edit location');
    expect(screen.queryByTitle('Stored property location')).toBeNull();
  });
  it('re-rendering with new coordinates updates the shown text', () => {
    const { rerender } = render(<LocationField lat={1} lng={2} />);
    expect(screen.getByText('Lat 1.000000, Long 2.000000')).toBeInTheDocument();
    rerender(<LocationField lat={3} lng={4} />);
    expect(screen.getByText('Lat 3.000000, Long 4.000000')).toBeInTheDocument();
    expect(screen.queryByText('Lat 1.000000, Long 2.000000')).toBeNull();
  });
});

describe('LocationField: empty and invalid input', () => {
  it('Save is disabled for an empty draft', async () => {
    render(<LocationField onSave={vi.fn()} />);
    await open();
    expect(save()).toBeDisabled();
  });
  it.each([' ', '     ', '\t', '\n'])('Save stays disabled for whitespace-only input %j', async (ws) => {
    render(<LocationField onSave={vi.fn()} />);
    await open();
    await userEvent.type(input(), ws === '\n' ? ' ' : ws);
    expect(save()).toBeDisabled();
  });
  it('pressing Enter on an empty field does not call onSave', async () => {
    const onSave = vi.fn<Save>(async () => null);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), '{Enter}');
    expect(onSave).not.toHaveBeenCalled();
  });
  it('pressing Enter on a whitespace-only field does not call onSave either', async () => {
    const onSave = vi.fn<Save>(async () => null);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), '   {Enter}');
    expect(onSave).not.toHaveBeenCalled();
  });
  it('typing enables Save, clearing disables it again', async () => {
    render(<LocationField onSave={vi.fn()} />);
    await open();
    await userEvent.type(input(), '1');
    expect(save()).toBeEnabled();
    await userEvent.clear(input());
    expect(save()).toBeDisabled();
  });
  it.each([
    ['garbage text', 'not a place'],
    ['lat out of range', '123.4, 5.6'],
    ['only one number', '26.9'],
    ['emoji', '📍🏠'],
  ])('%s is handed to the server unchanged and its error is shown, form stays open', async (_n, text) => {
    const onSave = vi.fn<Save>(async () => 'Could not read that location.');
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), text);
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(text);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not read that location.');
    expect(input()).toHaveValue(text); // the reviewer's typing is not lost
  });
  it('a Google Maps link goes through verbatim, including its @ and commas', async () => {
    const url = 'https://www.google.com/maps/place/Jaipur/@26.9124336,75.7872709,15z/data=!3m1!4b1';
    const onSave = vi.fn<Save>(async () => null);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.click(input());
    await userEvent.paste(url);
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(url);
  });
  it('very long text (5,000 chars) is accepted by the field and passed on in full', async () => {
    const long = '9'.repeat(5000);
    const onSave = vi.fn<Save>(async () => 'Too long');
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.click(input());
    await userEvent.paste(long);
    expect(input()).toHaveValue(long);
    await userEvent.click(save());
    expect(onSave.mock.calls[0]![0]).toHaveLength(5000);
  });
  it('a server error containing markup is shown as text, never injected as HTML', async () => {
    const onSave = vi.fn<Save>(async () => '<img src=x onerror=alert(1)> <b>bold</b>');
    const { container } = render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('<img src=x onerror=alert(1)> <b>bold</b>');
    expect(container.querySelector('img, b')).toBeNull();
  });
  it('an empty-string error from the server is treated as success (nothing to show)', async () => {
    const onSave = vi.fn<Save>(async () => '');
    render(<LocationField lat={1} lng={2} onSave={onSave} />);
    await open('Edit location');
    await userEvent.click(save());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit location' })).toBeInTheDocument());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('LocationField: cancel, error lifecycle and success', () => {
  it('Cancel leaves edit mode without saving and restores the entry button', async () => {
    const onSave = vi.fn<Save>(async () => null);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), '1,2');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add location' })).toBeInTheDocument();
  });
  it('Cancel discards the draft: reopening an empty field starts empty again', async () => {
    render(<LocationField onSave={vi.fn()} />);
    await open();
    await userEvent.type(input(), 'half typed');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await open();
    expect(input()).toHaveValue('');
  });
  it('Cancel discards edits to a stored location: reopening shows the stored value again', async () => {
    render(<LocationField lat={5} lng={6} onSave={vi.fn()} />);
    await open('Edit location');
    await userEvent.clear(input());
    await userEvent.type(input(), '70, 80');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Lat 5.000000, Long 6.000000')).toBeInTheDocument();
    await open('Edit location');
    expect(input()).toHaveValue('5, 6');
  });
  it('a failed save keeps the form open, then Cancel clears the error for good', async () => {
    render(<LocationField onSave={vi.fn<Save>(async () => 'Bad location')} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Bad location');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await open();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('a failed save followed by a good one removes the error and closes the form', async () => {
    const onSave = vi.fn<Save>().mockResolvedValueOnce('Bad location').mockResolvedValueOnce(null);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.type(input(), 'y');
    await userEvent.click(save());
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onSave).toHaveBeenLastCalledWith('xy');
  });
  it('a failed save re-enables Save so the reviewer can try again', async () => {
    render(<LocationField onSave={vi.fn<Save>(async () => 'nope')} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    await screen.findByRole('alert');
    expect(save()).toBeEnabled();
  });
  it('success closes the form and does not leave an alert behind', async () => {
    render(<LocationField onSave={vi.fn<Save>(async () => null)} />);
    await open();
    await userEvent.type(input(), '1, 2');
    await userEvent.click(save());
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });
  // BUG: LocationField.tsx:~48 the error is only cleared on Cancel/next submit, so a stale
  // "Could not read that location." stays under a field the reviewer has already corrected.
  // Fix: call setError(null) in the input's onChange.
  it.fails('the error disappears as soon as the reviewer edits the field', async () => {
    render(<LocationField onSave={vi.fn<Save>(async () => 'Could not read that location.')} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    await screen.findByRole('alert');
    await userEvent.type(input(), 'y');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  // BUG: LocationField.tsx:~22 `submit` writes the late result into state even after the form was
  // cancelled, so the error of an abandoned save appears when the form is opened again.
  // Fix: ignore the result when the draft was cancelled (track an attempt id in a ref), or clear
  // the error when opening the form.
  it.fails('an error from a save that was cancelled mid-flight does not resurface when reopened', async () => {
    const d = deferred<string | null>();
    render(<LocationField onSave={() => d.promise} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    d.resolve('Stale failure');
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    await open();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  // BUG: LocationField.tsx:~22 no try/finally: if onSave rejects (network drop) `busy` stays true
  // and Save is disabled for good. Skipped because the rejection is unhandled and would fail the run.
  // Fix: wrap the await in try/catch/finally and show a generic error.
  it.skip('a rejecting onSave does not leave the form stuck in the busy state', async () => {
    render(<LocationField onSave={() => Promise.reject(new Error('offline'))} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    await waitFor(() => expect(save()).toBeEnabled());
  });
  // BUG (minor, keyboard a11y): Escape does not close the inline form.
  it.fails('Escape cancels the edit', async () => {
    render(<LocationField onSave={vi.fn()} />);
    await open();
    await userEvent.type(input(), 'x{Escape}');
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('LocationField: pending, double submit and keyboard', () => {
  it('Save is disabled while pending and a double click calls onSave once', async () => {
    const d = deferred<string | null>();
    const onSave = vi.fn<Save>(() => d.promise);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), '1,2');
    await userEvent.dblClick(save());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(save()).toBeDisabled();
    d.resolve(null);
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it('Enter pressed repeatedly while pending still saves once', async () => {
    const d = deferred<string | null>();
    const onSave = vi.fn<Save>(() => d.promise);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), '1,2{Enter}{Enter}{Enter}');
    expect(onSave).toHaveBeenCalledTimes(1);
    d.resolve(null);
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  });
  it('the draft is still editable while a save is in flight', async () => {
    const d = deferred<string | null>();
    render(<LocationField onSave={() => d.promise} />);
    await open();
    await userEvent.type(input(), '1');
    await userEvent.click(save());
    await userEvent.type(input(), '2');
    expect(input()).toHaveValue('12');
    d.resolve('err');
    await screen.findByRole('alert');
  });
  it('Enter submits the typed text', async () => {
    const onSave = vi.fn<Save>(async () => null);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), '26.9, 75.8{Enter}');
    expect(onSave).toHaveBeenCalledWith('26.9, 75.8');
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  });
  it('an unchanged stored location can be re-submitted as is', async () => {
    const onSave = vi.fn<Save>(async () => null);
    render(<LocationField lat={26.9124} lng={75.7873} onSave={onSave} />);
    await open('Edit location');
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith('26.9124, 75.7873');
  });
  it('Tab walks input -> Save -> Cancel', async () => {
    render(<LocationField onSave={vi.fn()} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.tab();
    expect(save()).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });
  it('Cancel is a plain button: pressing it by keyboard never submits', async () => {
    const onSave = vi.fn<Save>(async () => null);
    render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), 'x');
    screen.getByRole('button', { name: 'Cancel' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
  it('the entry button is reachable and activates with the keyboard', async () => {
    render(<LocationField onSave={vi.fn()} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Add location' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(input()).toBeInTheDocument();
  });
  it('the error is announced as an alert and the input has an accessible name', async () => {
    render(<LocationField onSave={vi.fn<Save>(async () => 'oops')} />);
    await open();
    await userEvent.type(input(), 'x');
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('oops');
    expect(screen.getByLabelText('Property location')).toBe(input());
  });
  it('if onSave goes away mid-edit, submitting is a harmless no-op', async () => {
    const onSave = vi.fn<Save>(async () => null);
    const { rerender } = render(<LocationField onSave={onSave} />);
    await open();
    await userEvent.type(input(), 'x');
    rerender(<LocationField />);
    await userEvent.type(input(), '{Enter}');
    expect(onSave).not.toHaveBeenCalled();
    expect(input()).toBeInTheDocument();
  });
});
