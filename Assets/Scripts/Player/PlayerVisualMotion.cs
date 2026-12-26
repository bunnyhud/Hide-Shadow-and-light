using Mirror;
using UnityEngine;

namespace HideAndSeek.Player
{
    [DisallowMultipleComponent]
    public sealed class PlayerVisualMotion : NetworkBehaviour
    {
        [SerializeField] private Transform leftArm;
        [SerializeField] private Transform rightArm;
        [SerializeField] private Transform leftLeg;
        [SerializeField] private Transform rightLeg;
        [SerializeField, Range(5f, 45f)] private float swingAngle = 28f;
        [SerializeField, Min(0.1f)] private float cycleSpeed = 1.8f;

        private Vector3 previousPosition;
        private Quaternion leftArmRest;
        private Quaternion rightArmRest;
        private Quaternion leftLegRest;
        private Quaternion rightLegRest;
        private float cycle;

        private void Awake()
        {
            if (leftArm == null) leftArm = transform.Find("LeftArm");
            if (rightArm == null) rightArm = transform.Find("RightArm");
            if (leftLeg == null) leftLeg = transform.Find("LeftLeg");
            if (rightLeg == null) rightLeg = transform.Find("RightLeg");

            leftArmRest = leftArm != null ? leftArm.localRotation : Quaternion.identity;
            rightArmRest = rightArm != null ? rightArm.localRotation : Quaternion.identity;
            leftLegRest = leftLeg != null ? leftLeg.localRotation : Quaternion.identity;
            rightLegRest = rightLeg != null ? rightLeg.localRotation : Quaternion.identity;
            previousPosition = transform.position;
        }

        private void Update()
        {
            if (isLocalPlayer) return;

            Vector3 delta = transform.position - previousPosition;
            previousPosition = transform.position;
            delta.y = 0f;

            float speed = Time.deltaTime > 0f ? delta.magnitude / Time.deltaTime : 0f;
            if (speed < 0.12f)
            {
                ReturnToRest();
                return;
            }

            cycle += Time.deltaTime * cycleSpeed * Mathf.Clamp(speed, 0.5f, 5f);
            float swing = Mathf.Sin(cycle) * swingAngle;
            ApplySwing(swing);
        }

        private void ApplySwing(float swing)
        {
            if (leftArm != null)
                leftArm.localRotation = leftArmRest * Quaternion.Euler(-swing, 0f, 0f);
            if (rightArm != null)
                rightArm.localRotation = rightArmRest * Quaternion.Euler(swing, 0f, 0f);
            if (leftLeg != null)
                leftLeg.localRotation = leftLegRest * Quaternion.Euler(swing, 0f, 0f);
            if (rightLeg != null)
                rightLeg.localRotation = rightLegRest * Quaternion.Euler(-swing, 0f, 0f);
        }

        private void ReturnToRest()
        {
            float blend = Time.deltaTime * 8f;
            if (leftArm != null) leftArm.localRotation = Quaternion.Slerp(leftArm.localRotation, leftArmRest, blend);
            if (rightArm != null) rightArm.localRotation = Quaternion.Slerp(rightArm.localRotation, rightArmRest, blend);
            if (leftLeg != null) leftLeg.localRotation = Quaternion.Slerp(leftLeg.localRotation, leftLegRest, blend);
            if (rightLeg != null) rightLeg.localRotation = Quaternion.Slerp(rightLeg.localRotation, rightLegRest, blend);
        }
    }
}