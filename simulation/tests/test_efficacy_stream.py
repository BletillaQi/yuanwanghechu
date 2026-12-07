import io
import json
import unittest

from topic1_efficacy.stream import read_stream


def frame(scope, offset, **columns):
    return {"type": "hours", "scope": scope, "offset": offset, "columns": columns}


def receive(*frames):
    metadata = {"type": "metadata", "schemaVersion": 1, "runId": "run-offshore",
                "loadBasis": "响应后用电负荷", "scoring": {"bounds": {}, "weights": {}}}
    return read_stream(io.StringIO("\n".join(json.dumps(row) for row in (metadata, *frames))))


class EfficacyStreamTests(unittest.TestCase):
    def test_interleaved_batches_keep_zeros_and_respective_series(self):
        payload, source = receive(
            frame("shared", 0, 时刻=["2025-01-01T00:00", "2025-01-01T01:00"]),
            frame("baseline", 0, 用电负荷_MW=[0]),
            frame("candidate", 0, 用电负荷_MW=[2, 0]),
            frame("baseline", 1, 用电负荷_MW=[1]),
        )
        self.assertEqual(source, {"runId": "run-offshore"})
        self.assertEqual(payload["baseline"]["timeseries"]["用电负荷_MW"], [0, 1])
        self.assertEqual(payload["candidate"]["timeseries"]["用电负荷_MW"], [2, 0])

    def test_duplicate_and_skipped_batches_are_rejected(self):
        for offset in (0, 2):
            with self.subTest(offset=offset), self.assertRaisesRegex(ValueError, "offset 应为 1"):
                receive(frame("baseline", 0, 用电负荷_MW=[1]),
                        frame("baseline", offset, 用电负荷_MW=[2]))

    def test_column_set_cannot_change_midstream(self):
        with self.assertRaisesRegex(ValueError, "前批不一致"):
            receive(frame("shared", 0, 时刻=["2025-01-01T00:00"]),
                    frame("shared", 1, 功率_MW=[2]))

