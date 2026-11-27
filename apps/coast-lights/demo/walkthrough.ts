import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Coast Lights: honest community year-in-review and highlights capsule',
  persona: 'demo-keeper',
  scenes: [
    {
      id: 'hook',
      say: [
        'At year-end, every lighthouse along this winter coast marks a community event from January to December.',
        'Tower height shows attendance, beam brightness shows newcomers, and quiet July rests under coastal fog.',
        'Sight-lines link sessions that shared attendees, so retention appears as a chain of light.',
      ],
      async run(h) {
        await h.goto('/', 'demo-keeper');
        await h.pause(2200);
      },
    },
    {
      id: 'lenses',
      say: [
        'Switching to the Format lens highlights in-person, online, and hybrid sessions alongside high no-show warnings.',
        'The Points lens scales offshore contributor buoys by weighted points, leaving unnamed members as anonymous grey markers.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Format/ }));
        await h.pause(1500);
        await h.click(h.page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Points/ }));
        await h.pause(1600);
      },
    },
    {
      id: 'today-focus',
      say: [
        'The Today panel surfaces the events that need attention first, like sessions whose no-show rate jumped above the format median.',
        'Selecting an alert focuses that lighthouse and opens its attendance, newcomer share, and suggested venue cap.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('button', { name: /no-show/i }).first());
        await h.pause(1800);
      },
    },
    {
      id: 'view-as',
      say: [
        'Keepers can switch between Keeper, Organiser, and Viewer perspectives right on the stage.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('radiogroup', { name: /View as/i }).getByRole('radio', { name: /Organiser/ }));
        await h.pause(1000);
        await h.click(h.page.getByRole('radiogroup', { name: /View as/i }).getByRole('radio', { name: /Keeper/ }));
        await h.pause(900);
      },
    },
    {
      id: 'lamp-room',
      say: [
        'In the Lamp room, organisers log events and immediately see a suggested registration cap derived from each format median.',
        'Overbooking is automatically capped at one-point-two-five times venue capacity.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('link', { name: 'Lamp room' }));
        await h.pause(1200);
        await h.fill(h.page.getByLabel('Venue capacity'), '80');
        await h.pause(1400);
      },
    },
    {
      id: 'buoys-consent',
      say: [
        'In Buoys, contribution points decay by zero-point-eight per repeat in a month, exposing a bus factor of four.',
        'Contributors without explicit consent are never named anywhere in the app—they always appear as a member.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('link', { name: 'Buoys' }));
        await h.pause(2000);
      },
    },
    {
      id: 'keepers-chest',
      say: [
        'In Keeper’s chest, the year’s highlights must span all four quarters, stay under forty percent per kind, and only name consented people.',
        'Once sealed, every caption is hidden behind a soft lock until next year’s open date and items become read-only.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('link', { name: "Keeper's chest" }));
        await h.pause(1400);
        await h.click(h.page.getByRole('button', { name: 'Seal capsule' }));
        await h.pause(2200);
      },
    },
    {
      id: 'chart-room',
      say: [
        'Finally, the Chart room prints the annual summary, marking cohorts under five as too small and merging small groups into other.',
        'Coast Lights gives user groups an honest year-in-review built on Microsoft Fabric.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('link', { name: 'Chart room' }));
        await h.pause(2200);
      },
    },
  ],
};
