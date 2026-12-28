import { describe, expect, test } from 'vitest';
import { accountViews } from './index';

describe('accountViews', () => {
    test('exports the four account pages and the subviews they compose', () => {
        expect(Object.keys(accountViews).sort()).toEqual([
            'account.apiKeys.create',
            'account.apiKeys.list',
            'account.avatar',
            'account.email',
            'account.password',
            'account.sshKeys.create',
            'account.sshKeys.list',
            'account.twoFactor',
            'page.account.activity',
            'page.account.api',
            'page.account.overview',
            'page.account.ssh',
        ]);
    });

    test('leaves activity.log to src/activity (the account page renders it with scope="account")', () => {
        expect('activity.log' in accountViews).toBe(false);
    });
});
