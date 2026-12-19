using System;
using System.Linq;
using MessagePack;
using ProcessSandbox.Abstractions;
using ProcessSandbox.Abstractions.Messages;
using Xunit;

namespace ProcessSandbox.Tests.Abstractions;

/// <summary>
/// The worker runs code the host does not trust, so everything the host reads back from it is
/// untrusted input. A hostile reply must never take the host down.
/// </summary>
public class UntrustedPayloadTests
{
    /// <summary>
    /// A result message carrying an unknown, absurdly nested extra field is read without crashing the host.
    /// MessagePack before 3.1.7 skipped such a field recursively and died with an uncatchable stack overflow
    /// (GHSA-vh6j-jc39-fggf), so a regression here kills the test run.
    /// </summary>
    [Fact]
    public void A_result_message_with_a_hostile_nested_extra_field_does_not_crash_the_host()
    {
        var correlationId = Guid.NewGuid();
        var genuine = MessagePackSerializer.Serialize(
            new MethodResultMessage { CorrelationId = correlationId }, SerializationHelper.Options);
        Assert.InRange(genuine[0], 0x90, 0x9e); // a fixarray with room for one more element

        var hostile = new[] { (byte)(genuine[0] + 1) }
            .Concat(genuine.Skip(1))
            .Concat(NestedArrays(1_000_000))
            .ToArray();

        var result = new IpcMessage(MessageType.MethodResult, hostile).GetMethodResult();

        Assert.Equal(correlationId, result.CorrelationId);
    }

    /// <summary>
    /// Everything crossing the pipe is read with MessagePack's settings for untrusted data, which add
    /// collision-resistant hashing so a reply cannot force dictionary lookups into quadratic time.
    /// </summary>
    [Fact]
    public void Values_crossing_the_pipe_are_read_as_untrusted_data()
    {
        Assert.True(SerializationHelper.Options.Security.HashCollisionResistant);
        Assert.InRange(SerializationHelper.Options.Security.MaximumObjectGraphDepth, 1, 500);
    }

    /// <summary>
    /// Ordinary values still round trip.
    /// </summary>
    [Fact]
    public void An_ordinary_return_value_round_trips()
    {
        var bytes = SerializationHelper.SerializeReturnValue(new[] { 1, 2, 3 });

        var value = SerializationHelper.DeserializeReturnValue(bytes, typeof(int[]));

        Assert.Equal(new[] { 1, 2, 3 }, value);
    }

    private static byte[] NestedArrays(int depth) =>
        Enumerable.Repeat((byte)0x91, depth).Append((byte)0xc0).ToArray(); // [[[...nil...]]]
}
