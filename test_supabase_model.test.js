
const { createModel } = require('./src/utils/supabaseModel');

// Mock Supabase Client
const mockBuilder = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    lt: jest.fn().mockReturnThis(),
    lte: jest.fn().mockReturnThis(),
    gt: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    neq: jest.fn().mockReturnThis(),
    match: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    then: jest.fn().mockImplementation((callback) => callback({ data: [], error: null }))
};

jest.mock('./src/utils/supabase', () => ({
    supabase: {
        from: jest.fn().mockReturnValue(mockBuilder)
    }
}));

const Giveaway = createModel('Giveaway');

describe('SupabaseModel Upgrades', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('should handle Date objects in simple queries (equality)', async () => {
        const date = new Date('2023-01-01T00:00:00.000Z');
        await Giveaway.find({ createdAt: date });

        // Should use .match() with ISO string
        expect(mockBuilder.match).toHaveBeenCalledWith({
            createdAt: '2023-01-01T00:00:00.000Z'
        });
    });

    test('should translate $lte operator to .lte()', async () => {
        const date = new Date('2023-01-01T00:00:00.000Z');
        await Giveaway.find({ endsAt: { $lte: date } });

        expect(mockBuilder.lte).toHaveBeenCalledWith('endsAt', '2023-01-01T00:00:00.000Z');
    });

    test('should translate $gte operator to .gte()', async () => {
        await Giveaway.find({ count: { $gte: 10 } });
        expect(mockBuilder.gte).toHaveBeenCalledWith('count', 10);
    });

    test('should translate $in operator to .in()', async () => {
        await Giveaway.find({ status: { $in: ['active', 'pending'] } });
        expect(mockBuilder.in).toHaveBeenCalledWith('status', ['active', 'pending']);
    });

    test('should mix simple equality and operators', async () => {
        await Giveaway.find({
            guildId: '123',
            count: { $gt: 5 }
        });

        expect(mockBuilder.match).toHaveBeenCalledWith({ guildId: '123' });
        expect(mockBuilder.gt).toHaveBeenCalledWith('count', 5);
    });
});
